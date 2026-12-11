import { Router } from 'express'
import { body, param, query } from 'express-validator'
import Equipment from '../models/Equipment.js'
import FaultCategory from '../models/FaultCategory.js'
import Lab from '../models/Lab.js'
import { authenticate, authorize } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError, sendData } from '../utils/http.js'

const router = Router()

router.get('/labs/manage', authenticate, authorize('ADMIN'), async (_req, res) => {
  const items = await Lab.find().sort({ name: 1 }).lean()
  return sendData(res, { items })
})

router.get('/labs', authenticate, async (_req, res) => {
  const items = await Lab.find({ active: true }).sort({ name: 1 }).lean()
  return sendData(res, { items })
})

router.get('/fault-categories', authenticate, async (_req, res) => {
  const items = await FaultCategory.find({ active: true }).sort({ name: 1 }).lean()
  return sendData(res, { items })
})

router.get('/fault-categories/manage', authenticate, authorize('ADMIN'), async (_req, res) => {
  const items = await FaultCategory.find().sort({ name: 1 }).lean()
  return sendData(res, { items })
})

router.get('/equipment',
  authenticate,
  query('status').optional().isIn(['AVAILABLE', 'FAULTY', 'UNDER_REPAIR', 'PENDING_VERIFICATION']),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 200 }),
  query('labId').optional().isMongoId().withMessage('Invalid laboratory identifier.'),
  validate,
  async (req, res) => {
    const page = Number(req.query.page || 1)
    const limit = Number(req.query.limit || 50)
    const filter = {}
    if (req.query.status) filter.status = req.query.status
    if (req.query.labId) filter.lab = req.query.labId
    const [items, total] = await Promise.all([
      Equipment.find(filter).populate('lab', 'name code').sort({ name: 1 }).skip((page - 1) * limit).limit(limit).lean(),
      Equipment.countDocuments(filter),
    ])
    return sendData(res, { items, total, page, limit })
  },
)

router.post('/equipment',
  authenticate,
  authorize('ADMIN'),
  body('name').isString().trim().isLength({ min: 2, max: 120 }),
  body('assetTag').isString().trim().isLength({ min: 2, max: 40 }),
  body('type').optional().isString().trim().isLength({ max: 80 }),
  body('labId').isMongoId(),
  validate,
  async (req, res) => {
    const lab = await Lab.findOne({ _id: req.body.labId, active: true })
    if (!lab) throw new AppError(404, 'The selected laboratory was not found.')
    const equipment = await Equipment.create({ name: req.body.name, assetTag: req.body.assetTag, type: req.body.type, lab: lab._id })
    return sendData(res, await equipment.populate('lab', 'name code'), 201)
  },
)

router.patch('/equipment/:id',
  authenticate,
  authorize('ADMIN'),
  param('id').isMongoId(),
  body('name').optional().isString().trim().isLength({ min: 2, max: 120 }),
  body('assetTag').optional().isString().trim().isLength({ min: 2, max: 40 }),
  body('type').optional().isString().trim().isLength({ max: 80 }),
  body('labId').optional().isMongoId(),
  body('notes').optional().isString().trim().isLength({ max: 500 }),
  validate,
  async (req, res) => {
    const update = { ...req.body }
    if (update.labId) {
      const lab = await Lab.findOne({ _id: update.labId, active: true })
      if (!lab) throw new AppError(404, 'The selected laboratory was not found.')
      update.lab = lab._id
      delete update.labId
    }
    if ('status' in update) throw new AppError(400, 'Equipment state is managed by the repair workflow.')
    const equipment = await Equipment.findByIdAndUpdate(req.params.id, { $set: update }, { returnDocument: 'after', runValidators: true }).populate('lab', 'name code')
    if (!equipment) throw new AppError(404, 'Equipment not found.')
    return sendData(res, equipment)
  },
)

router.post('/labs',
  authenticate,
  authorize('ADMIN'),
  body('name').isString().trim().isLength({ min: 2, max: 100 }),
  body('code').isString().trim().isLength({ min: 2, max: 20 }),
  body('building').optional().isString().trim().isLength({ max: 100 }),
  validate,
  async (req, res) => sendData(res, await Lab.create(req.body), 201),
)

router.patch('/labs/:id',
  authenticate,
  authorize('ADMIN'),
  param('id').isMongoId(),
  body('name').optional().isString().trim().isLength({ min: 2, max: 100 }),
  body('code').optional().isString().trim().isLength({ min: 2, max: 20 }),
  body('building').optional().isString().trim().isLength({ max: 100 }),
  body('active').optional().isBoolean(),
  validate,
  async (req, res) => {
    const lab = await Lab.findByIdAndUpdate(req.params.id, { $set: req.body }, { returnDocument: 'after', runValidators: true })
    if (!lab) throw new AppError(404, 'Laboratory not found.')
    return sendData(res, lab)
  },
)

router.post('/fault-categories',
  authenticate,
  authorize('ADMIN'),
  body('name').isString().trim().isLength({ min: 2, max: 80 }),
  validate,
  async (req, res) => sendData(res, await FaultCategory.create({ name: req.body.name }), 201),
)

router.patch('/fault-categories/:id/active',
  authenticate,
  authorize('ADMIN'),
  param('id').isMongoId().withMessage('Invalid fault category identifier.'),
  body('active').isBoolean().withMessage('Choose whether this category is active.'),
  validate,
  async (req, res) => {
    const category = await FaultCategory.findByIdAndUpdate(
      req.params.id,
      { $set: { active: req.body.active } },
      { returnDocument: 'after', runValidators: true },
    ).select('name active createdAt updatedAt')
    if (!category) throw new AppError(404, 'Fault category not found.')
    return sendData(res, category)
  },
)

export default router
