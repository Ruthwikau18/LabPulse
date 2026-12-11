import { Router } from 'express'
import { body, param, query } from 'express-validator'
import AuditLog from '../models/AuditLog.js'
import Equipment from '../models/Equipment.js'
import FaultCategory from '../models/FaultCategory.js'
import Issue from '../models/Issue.js'
import Lab from '../models/Lab.js'
import { authenticate, authorize } from '../middleware/auth.js'
import { handleCsvUpload } from '../middleware/upload.js'
import { validate } from '../middleware/validate.js'
import { csvCell, parseCsv } from '../utils/csv.js'
import { AppError, sendData } from '../utils/http.js'

const router = Router()
const equipmentStatuses = ['AVAILABLE', 'FAULTY', 'UNDER_REPAIR', 'PENDING_VERIFICATION']

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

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
  query('status').optional().isIn(equipmentStatuses),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 200 }),
  query('labId').optional().isMongoId().withMessage('Invalid laboratory identifier.'),
  query('search').optional().isString().trim().isLength({ max: 100 }),
  query('sort').optional().isIn(['name', 'status', 'updated']),
  validate,
  async (req, res) => {
    const page = Number(req.query.page || 1)
    const limit = Number(req.query.limit || 50)
    const filter = {}
    if (req.query.status) filter.status = req.query.status
    if (req.query.labId) filter.lab = req.query.labId
    if (req.query.search) {
      const pattern = new RegExp(escapeRegex(req.query.search), 'i')
      filter.$or = [{ name: pattern }, { assetTag: pattern }, { type: pattern }]
    }
    const sortQuery = req.query.sort === 'updated'
      ? { updatedAt: -1 }
      : req.query.sort === 'status'
        ? { status: 1, name: 1 }
        : { name: 1 }
    const [items, total] = await Promise.all([
      Equipment.find(filter).populate('lab', 'name code').sort(sortQuery).skip((page - 1) * limit).limit(limit).lean(),
      Equipment.countDocuments(filter),
    ])
    return sendData(res, { items, total, page, limit })
  },
)

router.get('/equipment/template.csv',
  authenticate,
  authorize('ADMIN'),
  (_req, res) => {
    const rows = [
      ['name', 'assetTag', 'type', 'labCode', 'notes'],
      ['Sample Workstation 11', 'DEMO-CL-01-PC-11', 'Desktop computer', 'CL-01', 'Sample template row; replace with real inventory'],
      ['Sample Oscilloscope 01', 'DEMO-CL-02-OSC-01', 'Lab equipment', 'CL-02', 'Sample template row; replace with real inventory'],
    ]
    const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="labpulse-equipment-template.csv"',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    return res.status(200).send(`\uFEFF${csv}`)
  },
)

router.post('/equipment/import',
  authenticate,
  authorize('ADMIN'),
  handleCsvUpload,
  async (req, res) => {
    const csvText = req.file ? req.file.buffer.toString('utf8') : req.body?.csv
    if (!csvText || typeof csvText !== 'string') {
      throw new AppError(400, 'Upload a CSV file or provide CSV text to import equipment.')
    }
    const rows = parseCsv(csvText)
    if (rows.length < 2) {
      throw new AppError(400, 'CSV must include a header row and at least one equipment row.')
    }
    if (rows.length > 501) {
      throw new AppError(400, 'Import is limited to 500 equipment rows per upload.')
    }

    const header = rows[0].map((col) => col.toLowerCase().replace(/\s+/g, ''))
    const colIndex = (aliases) => aliases.map((alias) => header.indexOf(alias)).find((idx) => idx !== -1) ?? -1
    const nameIdx = colIndex(['name', 'equipmentname'])
    const tagIdx = colIndex(['assettag', 'asset_tag', 'tag', 'id'])
    const labCodeIdx = colIndex(['labcode', 'lab_code', 'lab'])
    const typeIdx = colIndex(['type', 'equipmenttype'])
    const notesIdx = colIndex(['notes', 'note'])

    if (nameIdx === -1 || tagIdx === -1 || labCodeIdx === -1) {
      throw new AppError(400, 'CSV header must contain name, assetTag, and labCode columns.')
    }

    const [labs, existingEquipment] = await Promise.all([
      Lab.find({ active: true }).select('_id code name').lean(),
      Equipment.find().select('assetTag').lean(),
    ])
    const labByCode = new Map(labs.map((lab) => [lab.code.toUpperCase(), lab]))
    const seenTags = new Set(existingEquipment.map((item) => item.assetTag.toUpperCase()))

    const toInsert = []
    const errors = []
    let skipped = 0

    for (let idx = 1; idx < rows.length; idx += 1) {
      const row = rows[idx]
      const rowNum = idx + 1
      const name = (row[nameIdx] || '').trim()
      const assetTag = (row[tagIdx] || '').trim().toUpperCase()
      const labCode = (row[labCodeIdx] || '').trim().toUpperCase()
      const type = (typeIdx !== -1 ? row[typeIdx] : '').trim() || 'Computer'
      const notes = (notesIdx !== -1 ? row[notesIdx] : '').trim()

      if (!name || name.length < 2 || name.length > 120) {
        errors.push(`Row ${rowNum}: Equipment name must be 2–120 characters.`)
        continue
      }
      if (!assetTag || assetTag.length < 2 || assetTag.length > 40) {
        errors.push(`Row ${rowNum}: Asset tag must be 2–40 characters.`)
        continue
      }
      const lab = labByCode.get(labCode)
      if (!lab) {
        errors.push(`Row ${rowNum}: Active laboratory with code "${labCode || 'empty'}" was not found.`)
        continue
      }
      if (seenTags.has(assetTag)) {
        skipped += 1
        continue
      }
      seenTags.add(assetTag)
      toInsert.push({
        name,
        assetTag,
        type: type.slice(0, 80),
        lab: lab._id,
        status: 'AVAILABLE',
        ...(notes ? { notes: notes.slice(0, 500) } : {}),
      })
    }

    let imported = 0
    if (toInsert.length) {
      const inserted = await Equipment.insertMany(toInsert)
      imported = inserted.length
      await AuditLog.create({
        actor: req.user._id,
        action: 'EQUIPMENT_IMPORTED',
        entityType: 'Equipment',
        entityId: inserted[0]._id,
        metadata: { imported, skipped, errorCount: errors.length },
      })
    }

    return sendData(res, { imported, skipped, errors: errors.slice(0, 20) }, 201)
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
    await AuditLog.create({
      actor: req.user._id,
      action: 'EQUIPMENT_CREATED',
      entityType: 'Equipment',
      entityId: equipment._id,
      metadata: { assetTag: equipment.assetTag },
    })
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
  async (req, res) => {
    const lab = await Lab.create(req.body)
    await AuditLog.create({
      actor: req.user._id,
      action: 'LAB_CREATED',
      entityType: 'Lab',
      entityId: lab._id,
      metadata: { code: lab.code },
    })
    return sendData(res, lab, 201)
  },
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

router.delete('/equipment/:id',
  authenticate,
  authorize('ADMIN'),
  param('id').isMongoId().withMessage('Invalid equipment identifier.'),
  validate,
  async (req, res) => {
    const item = await Equipment.findById(req.params.id)
    if (!item) throw new AppError(404, 'Equipment not found.')
    const linkedIssue = await Issue.exists({ equipment: item._id })
    if (linkedIssue) {
      throw new AppError(409, 'This equipment has recorded fault tickets and cannot be deleted.')
    }
    await Equipment.deleteOne({ _id: item._id })
    await AuditLog.create({
      actor: req.user._id,
      action: 'EQUIPMENT_DELETED',
      entityType: 'Equipment',
      entityId: item._id,
      metadata: { assetTag: item.assetTag },
    })
    return sendData(res, { deleted: true, id: req.params.id })
  },
)

router.delete('/labs/:id',
  authenticate,
  authorize('ADMIN'),
  param('id').isMongoId().withMessage('Invalid laboratory identifier.'),
  validate,
  async (req, res) => {
    const lab = await Lab.findById(req.params.id)
    if (!lab) throw new AppError(404, 'Laboratory not found.')
    const [hasEquipment, hasIssues] = await Promise.all([
      Equipment.exists({ lab: lab._id }),
      Issue.exists({ lab: lab._id }),
    ])
    if (hasEquipment || hasIssues) {
      throw new AppError(409, 'Remove or reassign equipment in this lab first, or mark the lab inactive.')
    }
    await Lab.deleteOne({ _id: lab._id })
    await AuditLog.create({
      actor: req.user._id,
      action: 'LAB_DELETED',
      entityType: 'Lab',
      entityId: lab._id,
      metadata: { code: lab.code },
    })
    return sendData(res, { deleted: true, id: req.params.id })
  },
)

router.delete('/fault-categories/:id',
  authenticate,
  authorize('ADMIN'),
  param('id').isMongoId().withMessage('Invalid fault category identifier.'),
  validate,
  async (req, res) => {
    const category = await FaultCategory.findById(req.params.id)
    if (!category) throw new AppError(404, 'Fault category not found.')
    const linkedIssue = await Issue.exists({ category: category._id })
    if (linkedIssue) {
      throw new AppError(409, 'This category is used by existing tickets; deactivate it instead.')
    }
    await FaultCategory.deleteOne({ _id: category._id })
    return sendData(res, { deleted: true, id: req.params.id })
  },
)

export default router
