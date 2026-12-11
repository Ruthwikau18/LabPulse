import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { Router } from 'express'
import mongoose from 'mongoose'
import { body, param, query } from 'express-validator'
import AuditLog from '../models/AuditLog.js'
import Equipment from '../models/Equipment.js'
import FaultCategory from '../models/FaultCategory.js'
import Issue from '../models/Issue.js'
import IssueAssignment from '../models/IssueAssignment.js'
import IssueStatusHistory from '../models/IssueStatusHistory.js'
import Lab from '../models/Lab.js'
import RepairRecord from '../models/RepairRecord.js'
import VerificationRecord from '../models/VerificationRecord.js'
import { authenticate, authorize } from '../middleware/auth.js'
import { handleIssueImageUpload, removeUploadedFile, uploadsDir } from '../middleware/upload.js'
import { validate } from '../middleware/validate.js'
import { publishIssueUpdate } from '../services/realtime.js'
import {
  assertVerificationAllowed,
  canViewIssue,
  getVerificationTransition,
  issuePriorities,
  issueStatuses,
} from '../services/workflowRules.js'
import { csvCell } from '../utils/csv.js'
import { AppError, sendData } from '../utils/http.js'

const router = Router()
router.use(authenticate)

const csvExportLimit = 10000
const priorityRank = { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 }

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function transaction(work) {
  return async (req, res) => {
    const session = await mongoose.startSession()
    let result
    try {
      await session.withTransaction(async () => { result = await work(req, session) })
    } catch (error) {
      if (req.file?.filename) removeUploadedFile(req.file.filename)
      throw error
    } finally {
      await session.endSession()
    }
    if (result?.issue) publishIssueUpdate(result.issue)
    return sendData(res, result?.data ?? result, result?.status || 200)
  }
}

async function writeHistory(session, issue, actor, from, to, note) {
  await IssueStatusHistory.create([{ issue: issue._id, actor: actor._id, from, to, note }], { session })
}

async function writeAudit(session, actor, action, issue, metadata = {}) {
  await AuditLog.create([{ actor: actor._id, action, entityType: 'Issue', entityId: issue._id, metadata }], { session })
}

function issueVisibility(user, scope) {
  if (user.role === 'STUDENT') return { reporter: user._id }
  if (user.role === 'TECHNICIAN') {
    if (scope === 'queue') return { status: 'REPORTED', assignedTechnician: null }
    if (scope === 'assigned') return { assignedTechnician: user._id }
    return { $or: [{ assignedTechnician: user._id }, { status: 'REPORTED', assignedTechnician: null }] }
  }
  if (user.role === 'LAB_ASSISTANT') {
    return { status: { $in: ['REPAIR_COMPLETED_PENDING_VERIFICATION', 'VERIFIED'] } }
  }
  return {}
}

function sanitizeIssueAttachment(issue) {
  const { attachment, ...rest } = issue
  return {
    ...rest,
    priority: issue.priority || 'MEDIUM',
    hasAttachment: Boolean(attachment?.filename),
    attachmentMeta: attachment?.filename
      ? { originalName: attachment.originalName, mimeType: attachment.mimeType, size: attachment.size }
      : null,
  }
}

router.get('/',
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().isIn(issueStatuses),
  query('priority').optional().isIn(issuePriorities),
  query('labId').optional().isMongoId().withMessage('Invalid laboratory identifier.'),
  query('search').optional().isString().trim().isLength({ max: 100 }),
  query('sort').optional().isIn(['updated', 'newest', 'oldest', 'priority']),
  query('scope').optional().isIn(['all', 'queue', 'assigned']),
  validate,
  async (req, res) => {
    const page = Number(req.query.page || 1)
    const limit = Number(req.query.limit || 20)
    const filter = { $and: [issueVisibility(req.user, req.query.scope)] }
    if (req.query.status) filter.$and.push({ status: req.query.status })
    if (req.query.priority) filter.$and.push({ priority: req.query.priority })
    if (req.query.labId) filter.$and.push({ lab: req.query.labId })
    if (req.query.search) {
      const pattern = new RegExp(escapeRegex(req.query.search), 'i')
      const [matchingEquipment, matchingLabs, matchingCategories] = await Promise.all([
        Equipment.find({ $or: [{ name: pattern }, { assetTag: pattern }] }).select('_id').lean(),
        Lab.find({ $or: [{ name: pattern }, { code: pattern }] }).select('_id').lean(),
        FaultCategory.find({ name: pattern }).select('_id').lean(),
      ])
      filter.$and.push({
        $or: [
          { ticketId: pattern },
          { description: pattern },
          { equipment: { $in: matchingEquipment.map((item) => item._id) } },
          { lab: { $in: matchingLabs.map((item) => item._id) } },
          { category: { $in: matchingCategories.map((item) => item._id) } },
        ],
      })
    }

    const sortParam = req.query.sort || 'updated'
    const sortQuery = sortParam === 'newest'
      ? { createdAt: -1 }
      : sortParam === 'oldest'
        ? { createdAt: 1 }
        : { updatedAt: -1 }

    const [rawItems, total] = await Promise.all([
      Issue.find(filter)
        .populate('reporter', 'name')
        .populate('equipment', 'name assetTag type')
        .populate('lab', 'name code')
        .populate('category', 'name')
        .populate('assignedTechnician', 'name')
        .sort(sortQuery)
        .skip(sortParam === 'priority' ? 0 : (page - 1) * limit)
        .limit(sortParam === 'priority' ? 200 : limit)
        .lean(),
      Issue.countDocuments(filter),
    ])

    let items = rawItems.map(sanitizeIssueAttachment)
    if (sortParam === 'priority') {
      items = items
        .sort((a, b) => (priorityRank[b.priority] || 0) - (priorityRank[a.priority] || 0) || new Date(b.createdAt) - new Date(a.createdAt))
        .slice((page - 1) * limit, page * limit)
    }

    return sendData(res, { items, total, page, limit })
  },
)

router.get('/my-work',
  authorize('TECHNICIAN'),
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().isIn(issueStatuses),
  validate,
  async (req, res) => {
    const page = Number(req.query.page || 1)
    const limit = Number(req.query.limit || 25)
    const filter = { assignedTechnician: req.user._id }
    if (req.query.status) filter.status = req.query.status
    const [rawItems, total] = await Promise.all([
      Issue.find(filter)
        .populate('reporter', 'name')
        .populate('equipment', 'name assetTag type')
        .populate('lab', 'name code')
        .populate('category', 'name')
        .populate('assignedTechnician', 'name')
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Issue.countDocuments(filter),
    ])
    return sendData(res, { items: rawItems.map(sanitizeIssueAttachment), total, page, limit })
  },
)

router.get('/export.csv',
  authorize('ADMIN'),
  query('status').optional().isIn(issueStatuses),
  query('priority').optional().isIn(issuePriorities),
  query('labId').optional().isMongoId().withMessage('Invalid laboratory identifier.'),
  validate,
  async (req, res) => {
    const filter = {}
    if (req.query.status) filter.status = req.query.status
    if (req.query.priority) filter.priority = req.query.priority
    if (req.query.labId) filter.lab = req.query.labId
    const issues = await Issue.find(filter)
      .populate('reporter', 'name')
      .populate('equipment', 'name assetTag')
      .populate('lab', 'name code')
      .populate('category', 'name')
      .populate('assignedTechnician', 'name')
      .sort({ createdAt: -1 })
      .limit(csvExportLimit + 1)
      .lean()
    if (issues.length > csvExportLimit) {
      throw new AppError(413, `This export exceeds ${csvExportLimit} tickets. Apply a status or laboratory filter and try again.`)
    }

    const columns = [
      ['Ticket ID', (issue) => issue.ticketId],
      ['Status', (issue) => issue.status],
      ['Priority', (issue) => issue.priority || 'MEDIUM'],
      ['Reported at', (issue) => issue.createdAt?.toISOString()],
      ['Updated at', (issue) => issue.updatedAt?.toISOString()],
      ['Verified at', (issue) => issue.verifiedAt?.toISOString()],
      ['Reporter', (issue) => issue.reporter?.name],
      ['Laboratory', (issue) => issue.lab?.name],
      ['Lab code', (issue) => issue.lab?.code],
      ['Equipment', (issue) => issue.equipment?.name],
      ['Asset tag', (issue) => issue.equipment?.assetTag],
      ['Fault category', (issue) => issue.category?.name],
      ['Description', (issue) => issue.description],
      ['Assigned technician', (issue) => issue.assignedTechnician?.name],
      ['Diagnosis', (issue) => issue.diagnosis],
      ['Repair performed', (issue) => issue.repairAction],
    ]
    const csv = [
      columns.map(([header]) => csvCell(header)).join(','),
      ...issues.map((issue) => columns.map(([, getValue]) => csvCell(getValue(issue))).join(',')),
    ].join('\r\n')

    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="labpulse-tickets-${new Date().toISOString().slice(0, 10)}.csv"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    })
    return res.status(200).send(`\uFEFF${csv}`)
  },
)

router.post('/',
  authorize('STUDENT', 'ADMIN'),
  handleIssueImageUpload,
  body('labId').isMongoId().withMessage('Select a valid laboratory.'),
  body('equipmentId').isMongoId().withMessage('Select valid equipment.'),
  body('categoryId').isMongoId().withMessage('Select a fault category.'),
  body('priority').optional().isIn(issuePriorities).withMessage('Select a valid priority level.'),
  body('description').isString().trim().isLength({ min: 8, max: 1200 }).withMessage('Describe the fault in 8–1200 characters.'),
  (req, res, next) => validate(req, res, (err) => {
    if (err && req.file?.filename) removeUploadedFile(req.file.filename)
    return next(err)
  }),
  transaction(async (req, session) => {
    const lab = await Lab.findOne({ _id: req.body.labId, active: true }).session(session)
    if (!lab) throw new AppError(404, 'The selected laboratory was not found.')
    const category = await FaultCategory.findOne({ _id: req.body.categoryId, active: true }).session(session)
    if (!category) throw new AppError(404, 'The selected fault category was not found.')
    const equipment = await Equipment.findOneAndUpdate(
      { _id: req.body.equipmentId, lab: lab._id, status: 'AVAILABLE' },
      { $set: { status: 'FAULTY' } },
      { returnDocument: 'after', session },
    )
    if (!equipment) throw new AppError(409, 'That equipment is unavailable or does not belong to the selected lab.')

    const ticketId = `LP-${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
    const priority = req.body.priority || 'MEDIUM'
    const attachment = req.file
      ? {
          filename: req.file.filename,
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          size: req.file.size,
        }
      : undefined
    const [issue] = await Issue.create([{
      ticketId,
      reporter: req.user._id,
      lab: lab._id,
      equipment: equipment._id,
      category: category._id,
      priority,
      attachment,
      description: req.body.description,
      status: 'REPORTED',
    }], { session })
    await writeHistory(session, issue, req.user, null, 'REPORTED', `Fault reported (${priority} priority).`)
    await writeAudit(session, req.user, 'ISSUE_REPORTED', issue, { equipment: equipment.assetTag, priority })
    return {
      issue,
      status: 201,
      data: {
        id: issue.id,
        ticketId: issue.ticketId,
        status: issue.status,
        priority: issue.priority,
        createdAt: issue.createdAt,
        hasAttachment: Boolean(attachment),
      },
    }
  }),
)

router.get('/:id',
  param('id').isMongoId().withMessage('Invalid ticket identifier.'),
  validate,
  async (req, res) => {
    const issue = await Issue.findById(req.params.id)
      .populate('reporter', 'name')
      .populate('equipment', 'name assetTag type status')
      .populate('lab', 'name code')
      .populate('category', 'name')
      .populate('assignedTechnician', 'name')
      .lean()
    if (!issue) throw new AppError(404, 'Ticket not found.')
    if (!canViewIssue(issue, req.user)) throw new AppError(403, 'You do not have permission to view this ticket.')
    const [history, repairs, verifications] = await Promise.all([
      IssueStatusHistory.find({ issue: issue._id }).populate('actor', 'name role').sort({ createdAt: 1 }).lean(),
      RepairRecord.find({ issue: issue._id }).populate('technician', 'name').sort({ submittedAt: -1 }).lean(),
      VerificationRecord.find({ issue: issue._id }).populate('verifier', 'name role').sort({ verifiedAt: -1 }).lean(),
    ])
    return sendData(res, { ...sanitizeIssueAttachment(issue), history, repairs, verifications })
  },
)

router.get('/:id/attachment',
  param('id').isMongoId().withMessage('Invalid ticket identifier.'),
  validate,
  async (req, res) => {
    const issue = await Issue.findById(req.params.id).select('reporter assignedTechnician status attachment').lean()
    if (!issue) throw new AppError(404, 'Ticket not found.')
    if (!canViewIssue(issue, req.user)) throw new AppError(403, 'You do not have permission to view this attachment.')
    if (!issue.attachment?.filename) throw new AppError(404, 'No image was attached to this ticket.')

    const filePath = path.join(uploadsDir, path.basename(issue.attachment.filename))
    if (!fs.existsSync(filePath)) throw new AppError(404, 'Attachment file is not available.')

    res.set({
      'Content-Type': issue.attachment.mimeType || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, max-age=300',
    })
    return res.sendFile(filePath)
  },
)

router.post('/:id/claim',
  authorize('TECHNICIAN'),
  param('id').isMongoId().withMessage('Invalid ticket identifier.'),
  validate,
  transaction(async (req, session) => {
    const issue = await Issue.findOneAndUpdate(
      { _id: req.params.id, status: 'REPORTED', assignedTechnician: null },
      { $set: { assignedTechnician: req.user._id, status: 'ACKNOWLEDGED' } },
      { returnDocument: 'after', session },
    )
    if (!issue) throw new AppError(409, 'This ticket has already been claimed or is no longer available.')
    await IssueAssignment.create([{ issue: issue._id, technician: req.user._id }], { session })
    await writeHistory(session, issue, req.user, 'REPORTED', 'ACKNOWLEDGED', 'Technician claimed the ticket.')
    await writeAudit(session, req.user, 'ISSUE_CLAIMED', issue)
    return { issue, data: { id: issue.id, status: issue.status } }
  }),
)

router.post('/:id/start-repair',
  authorize('TECHNICIAN'),
  param('id').isMongoId().withMessage('Invalid ticket identifier.'),
  validate,
  transaction(async (req, session) => {
    const issue = await Issue.findOneAndUpdate(
      { _id: req.params.id, assignedTechnician: req.user._id, status: 'ACKNOWLEDGED' },
      { $set: { status: 'UNDER_REPAIR' } },
      { returnDocument: 'after', session },
    )
    if (!issue) throw new AppError(409, 'Only the assigned technician can start repair on an acknowledged ticket.')
    const equipment = await Equipment.updateOne({ _id: issue.equipment, status: 'FAULTY' }, { $set: { status: 'UNDER_REPAIR' } }, { session })
    if (equipment.modifiedCount !== 1) throw new AppError(409, 'Equipment status changed; refresh the ticket and try again.')
    await writeHistory(session, issue, req.user, 'ACKNOWLEDGED', 'UNDER_REPAIR', 'Repair started.')
    await writeAudit(session, req.user, 'REPAIR_STARTED', issue)
    return { issue, data: { id: issue.id, status: issue.status } }
  }),
)

router.post('/:id/submit-repair',
  authorize('TECHNICIAN'),
  param('id').isMongoId().withMessage('Invalid ticket identifier.'),
  body('diagnosis').isString().trim().isLength({ min: 5, max: 1200 }).withMessage('Enter a diagnosis in 5–1200 characters.'),
  body('action').isString().trim().isLength({ min: 5, max: 1600 }).withMessage('Describe the repair action in 5–1600 characters.'),
  validate,
  transaction(async (req, session) => {
    const issue = await Issue.findOneAndUpdate(
      { _id: req.params.id, assignedTechnician: req.user._id, status: 'UNDER_REPAIR' },
      { $set: { status: 'REPAIR_COMPLETED_PENDING_VERIFICATION', diagnosis: req.body.diagnosis, repairAction: req.body.action } },
      { returnDocument: 'after', session },
    )
    if (!issue) throw new AppError(409, 'Only the assigned technician can submit an active repair.')
    const equipment = await Equipment.updateOne({ _id: issue.equipment, status: 'UNDER_REPAIR' }, { $set: { status: 'PENDING_VERIFICATION' } }, { session })
    if (equipment.modifiedCount !== 1) throw new AppError(409, 'Equipment status changed; refresh the ticket and try again.')
    await RepairRecord.create([{ issue: issue._id, technician: req.user._id, diagnosis: req.body.diagnosis, action: req.body.action }], { session })
    await writeHistory(session, issue, req.user, 'UNDER_REPAIR', 'REPAIR_COMPLETED_PENDING_VERIFICATION', 'Repair submitted for an independent check.')
    await writeAudit(session, req.user, 'REPAIR_SUBMITTED', issue)
    return { issue, data: { id: issue.id, status: issue.status } }
  }),
)

router.post('/:id/verify',
  authorize('LAB_ASSISTANT', 'ADMIN'),
  param('id').isMongoId().withMessage('Invalid ticket identifier.'),
  body('approved').isBoolean().withMessage('Choose whether the repair passed verification.'),
  body('reason').optional().isString().trim().isLength({ max: 1200 }),
  validate,
  transaction(async (req, session) => {
    const issue = await Issue.findOne({ _id: req.params.id, status: 'REPAIR_COMPLETED_PENDING_VERIFICATION' }).session(session)
    if (!issue) throw new AppError(409, 'This ticket is not waiting for verification.')
    assertVerificationAllowed(issue, req.user._id)
    const approved = req.body.approved
    if (!approved && !req.body.reason?.trim()) throw new AppError(400, 'A reason is required when returning a repair for more work.')

    const { issueStatus: nextStatus, equipmentStatus } = getVerificationTransition(approved)
    const equipment = await Equipment.updateOne({ _id: issue.equipment, status: 'PENDING_VERIFICATION' }, { $set: { status: equipmentStatus } }, { session })
    if (equipment.modifiedCount !== 1) throw new AppError(409, 'Equipment status changed; no verification was recorded.')
    issue.status = nextStatus
    if (approved) issue.verifiedAt = new Date()
    await issue.save({ session })
    await VerificationRecord.create([{ issue: issue._id, verifier: req.user._id, approved, reason: req.body.reason?.trim() }], { session })
    await writeHistory(session, issue, req.user, 'REPAIR_COMPLETED_PENDING_VERIFICATION', nextStatus, approved ? 'Repair independently verified.' : req.body.reason.trim())
    await writeAudit(session, req.user, approved ? 'REPAIR_VERIFIED' : 'REPAIR_RETURNED', issue, { reason: req.body.reason?.trim() })
    return { issue, data: { id: issue.id, status: issue.status } }
  }),
)

router.delete('/:id',
  authorize('ADMIN'),
  param('id').isMongoId().withMessage('Invalid ticket identifier.'),
  validate,
  transaction(async (req, session) => {
    const issue = await Issue.findById(req.params.id).session(session)
    if (!issue) throw new AppError(404, 'Ticket not found.')

    await Promise.all([
      IssueStatusHistory.deleteMany({ issue: issue._id }, { session }),
      IssueAssignment.deleteMany({ issue: issue._id }, { session }),
      RepairRecord.deleteMany({ issue: issue._id }, { session }),
      VerificationRecord.deleteMany({ issue: issue._id }, { session }),
      Issue.deleteOne({ _id: issue._id }, { session }),
    ])

    if (issue.status !== 'VERIFIED') {
      const otherActive = await Issue.exists({ _id: { $ne: issue._id }, equipment: issue.equipment, status: { $ne: 'VERIFIED' } }).session(session)
      if (!otherActive) {
        await Equipment.updateOne({ _id: issue.equipment }, { $set: { status: 'AVAILABLE' } }, { session })
      }
    }

    if (issue.attachment?.filename) {
      removeUploadedFile(issue.attachment.filename)
    }

    await AuditLog.create([{
      actor: req.user._id,
      action: 'ISSUE_DELETED',
      entityType: 'Issue',
      entityId: issue._id,
      metadata: { ticketId: issue.ticketId },
    }], { session })

    return { data: { deleted: true, id: req.params.id, ticketId: issue.ticketId } }
  }),
)

export default router
