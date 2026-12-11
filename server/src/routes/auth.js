import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { body } from 'express-validator'
import User from '../models/User.js'
import { authenticate } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError, sendData } from '../utils/http.js'

const router = Router()

router.post('/login',
  body('email').isEmail().withMessage('Enter a valid campus email address.').normalizeEmail(),
  body('password').isString().isLength({ min: 8, max: 128 }).withMessage('Enter a valid password.'),
  validate,
  async (req, res) => {
    const user = await User.findOne({ email: req.body.email, active: true }).select('+passwordHash')
    if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) {
      throw new AppError(401, 'Email or password is incorrect.')
    }

    const token = jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '8h', issuer: 'labpulse' })
    return sendData(res, {
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    })
  },
)

router.post('/logout', authenticate, (_req, res) => sendData(res, { loggedOut: true }))
router.patch('/profile',
  authenticate,
  body('name').isString().trim().isLength({ min: 2, max: 100 }).withMessage('Name must be between 2 and 100 characters.'),
  validate,
  async (req, res) => {
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { name: req.body.name } },
      { new: true, runValidators: true },
    ).select('name email role active createdAt')
    if (!user) throw new AppError(404, 'The account could not be found.')
    return sendData(res, {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      active: user.active,
      createdAt: user.createdAt,
    })
  },
)
router.patch('/password',
  authenticate,
  body('currentPassword').isString().isLength({ min: 8, max: 128 }).withMessage('Enter your current password.'),
  body('newPassword').isString().isLength({ min: 12, max: 128 }).withMessage('Use a new password of at least 12 characters.')
    .custom((value, { req }) => value !== req.body.currentPassword).withMessage('Choose a password different from your current password.'),
  body('confirmPassword').isString().isLength({ min: 12, max: 128 }).withMessage('Confirm your new password.')
    .custom((value, { req }) => value === req.body.newPassword).withMessage('New password and confirmation must match.'),
  validate,
  async (req, res) => {
    const user = await User.findById(req.user._id).select('+passwordHash')
    if (!user) throw new AppError(404, 'The account could not be found.')
    if (!(await bcrypt.compare(req.body.currentPassword, user.passwordHash))) {
      throw new AppError(401, 'Your current password is incorrect.')
    }
    if (req.body.newPassword === req.body.currentPassword) {
      throw new AppError(400, 'Choose a password different from your current password.')
    }
    user.passwordHash = await bcrypt.hash(req.body.newPassword, 12)
    await user.save()
    return sendData(res, { passwordChanged: true })
  },
)
router.get('/me', authenticate, (req, res) => sendData(res, req.user))

export default router
