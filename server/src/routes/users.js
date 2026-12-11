import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { body, param } from 'express-validator'
import AuditLog from '../models/AuditLog.js'
import Issue from '../models/Issue.js'
import RepairRecord from '../models/RepairRecord.js'
import User from '../models/User.js'
import VerificationRecord from '../models/VerificationRecord.js'
import { authenticate, authorize } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError, sendData } from '../utils/http.js'

const router = Router()
router.use(authenticate, authorize('ADMIN'))

router.get('/', async (_req, res) => {
  const items = await User.find().select('name email role active createdAt').sort({ name: 1 }).lean()
  return sendData(res, { items })
})

router.post('/',
  body('name').isString().trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2–100 characters.'),
  body('email').isEmail().withMessage('Enter a valid email address.').normalizeEmail(),
  body('password').isString().isLength({ min: 12, max: 128 }).withMessage('Set an initial password of at least 12 characters.'),
  body('role').isIn(['STUDENT', 'TECHNICIAN', 'LAB_ASSISTANT', 'ADMIN']).withMessage('Select a valid role.'),
  validate,
  async (req, res) => {
    const existing = await User.exists({ email: req.body.email })
    if (existing) throw new AppError(409, 'An account with this email already exists.')
    const passwordHash = await bcrypt.hash(req.body.password, 12)
    const user = await User.create({ name: req.body.name, email: req.body.email, role: req.body.role, passwordHash })
    return sendData(res, { id: user.id, name: user.name, email: user.email, role: user.role, active: user.active }, 201)
  },
)

router.patch('/:id',
  param('id').isMongoId().withMessage('Invalid user identifier.'),
  body('name').optional().isString().trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2–100 characters.'),
  body('email').optional().isEmail().withMessage('Enter a valid email address.').normalizeEmail(),
  body('role').optional().isIn(['STUDENT', 'TECHNICIAN', 'LAB_ASSISTANT', 'ADMIN']).withMessage('Select a valid role.'),
  validate,
  async (req, res) => {
    const currentUser = await User.findById(req.params.id).select('name email role active')
    if (!currentUser) throw new AppError(404, 'User not found.')

    if (req.body.role && currentUser.role === 'ADMIN' && req.body.role !== 'ADMIN' && currentUser.active) {
      const activeAdmins = await User.countDocuments({ role: 'ADMIN', active: true })
      if (activeAdmins <= 1) throw new AppError(409, 'The last active administrator must keep the administrator role.')
    }
    if (req.body.email) {
      const existing = await User.findOne({ email: req.body.email, _id: { $ne: currentUser._id } }).select('_id')
      if (existing) throw new AppError(409, 'An account with this email already exists.')
    }

    const updates = {}
    if (req.body.name) updates.name = req.body.name
    if (req.body.email) updates.email = req.body.email
    if (req.body.role) updates.role = req.body.role
    const user = await User.findByIdAndUpdate(req.params.id, { $set: updates }, { returnDocument: 'after', runValidators: true })
      .select('name email role active createdAt')
    return sendData(res, user)
  },
)

router.patch('/:id/active',
  param('id').isMongoId().withMessage('Invalid user identifier.'),
  body('active').isBoolean().withMessage('Choose whether this account is active.'),
  validate,
  async (req, res) => {
    if (String(req.params.id) === String(req.user._id) && req.body.active === false) {
      throw new AppError(400, 'You cannot deactivate your own account.')
    }
    const currentUser = await User.findById(req.params.id).select('role active')
    if (!currentUser) throw new AppError(404, 'User not found.')
    if (currentUser.role === 'ADMIN' && currentUser.active && req.body.active === false) {
      const activeAdmins = await User.countDocuments({ role: 'ADMIN', active: true })
      if (activeAdmins <= 1) throw new AppError(409, 'The last active administrator cannot be deactivated.')
    }
    const user = await User.findByIdAndUpdate(req.params.id, { $set: { active: req.body.active } }, { returnDocument: 'after' }).select('name email role active')
    if (!user) throw new AppError(404, 'User not found.')
    return sendData(res, user)
  },
)

router.patch('/:id/password',
  param('id').isMongoId().withMessage('Invalid user identifier.'),
  body('password').isString().isLength({ min: 12, max: 128 }).withMessage('Set a temporary password of at least 12 characters.')
    .not().equals(''),
  validate,
  async (req, res) => {
    if (String(req.params.id) === String(req.user._id)) {
      throw new AppError(400, 'Use My profile to change your own password.')
    }
    const passwordHash = await bcrypt.hash(req.body.password, 12)
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { $set: { passwordHash } },
      { returnDocument: 'after' },
    ).select('name email role active')
    if (!user) throw new AppError(404, 'User not found.')
    return sendData(res, { id: user.id, name: user.name, role: user.role })
  },
)

router.delete('/:id',
  param('id').isMongoId().withMessage('Invalid user identifier.'),
  validate,
  async (req, res) => {
    if (String(req.params.id) === String(req.user._id)) {
      throw new AppError(400, 'You cannot delete your own account.')
    }
    const target = await User.findById(req.params.id).select('name email role active')
    if (!target) throw new AppError(404, 'User not found.')
    if (target.role === 'ADMIN' && target.active) {
      const activeAdmins = await User.countDocuments({ role: 'ADMIN', active: true })
      if (activeAdmins <= 1) throw new AppError(409, 'The last active administrator cannot be deleted.')
    }
    const [hasIssues, hasRepairs, hasVerifications] = await Promise.all([
      Issue.exists({ $or: [{ reporter: target._id }, { assignedTechnician: target._id }] }),
      RepairRecord.exists({ technician: target._id }),
      VerificationRecord.exists({ verifier: target._id }),
    ])
    if (hasIssues || hasRepairs || hasVerifications) {
      throw new AppError(409, 'This account is linked to ticket history. Deactivate it instead to preserve audit records.')
    }
    await User.deleteOne({ _id: target._id })
    await AuditLog.create({
      actor: req.user._id,
      action: 'USER_DELETED',
      entityType: 'User',
      entityId: target._id,
      metadata: { role: target.role },
    })
    return sendData(res, { deleted: true, id: req.params.id })
  },
)

export default router
