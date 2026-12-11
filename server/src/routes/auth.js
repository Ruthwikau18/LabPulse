import { Router } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { body } from 'express-validator'
import AuditLog from '../models/AuditLog.js'
import User from '../models/User.js'
import { authenticate } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError, sendData } from '../utils/http.js'

const router = Router()

router.post('/login',
  body('email').isEmail().withMessage('Enter a valid campus email address.').normalizeEmail(),
  body('password').isString().isLength({ min: 8, max: 128 }).withMessage('Enter a valid password.'),
  body('portal').optional().isIn(['user', 'admin']).withMessage('Select a valid login portal.'),
  validate,
  async (req, res) => {
    const user = await User.findOne({ email: req.body.email, active: true }).select('+passwordHash')
    if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) {
      throw new AppError(401, 'Email or password is incorrect.')
    }

    if (req.body.portal === 'admin' && user.role !== 'ADMIN') {
      throw new AppError(403, 'Administrator access required. Please sign in through the User Login portal.')
    }
    if (req.body.portal === 'user' && user.role === 'ADMIN') {
      throw new AppError(403, 'Administrator accounts must sign in through the Admin Login portal.')
    }

    const token = jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '8h', issuer: 'labpulse' })
    return sendData(res, {
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    })
  },
)

router.post('/register',
  body('name').isString().trim().isLength({ min: 2, max: 100 }).withMessage('Full name must be 2–100 characters.'),
  body('email').isEmail().withMessage('Enter a valid campus email address.').normalizeEmail(),
  body('password').isString().isLength({ min: 8, max: 128 }).withMessage('Password must be at least 8 characters.'),
  body('confirmPassword').optional().isString()
    .custom((value, { req }) => value === req.body.password).withMessage('Password and confirmation must match.'),
  validate,
  async (req, res) => {
    const existing = await User.exists({ email: req.body.email })
    if (existing) throw new AppError(409, 'An account with this email already exists.')

    const passwordHash = await bcrypt.hash(req.body.password, 12)
    // Public registration always creates a standard Student user account; elevated roles are admin-assigned.
    const user = await User.create({
      name: req.body.name,
      email: req.body.email,
      role: 'STUDENT',
      passwordHash,
      active: true,
    })

    await AuditLog.create({
      actor: user._id,
      action: 'USER_REGISTERED',
      entityType: 'User',
      entityId: user._id,
      metadata: { role: 'STUDENT' },
    })

    return sendData(res, {
      registered: true,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    }, 201)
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
