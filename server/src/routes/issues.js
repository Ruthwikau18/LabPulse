import crypto from 'node:crypto'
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
import { validate } from '../middleware/validate.js'
import { publishIssueUpdate } from '../services/realtime.js'
import { assertVerificationAllowed, getVerificationTransition } from '../services/workflowRules.js'
import { csvCell } from '../utils/csv.js'
import { AppError, sendData } from '../utils/http.js'

const router = Router()
router.use(authenticate)

const issueStatuses = ['REPORTED', 'ACKNOWLEDGED', 'UNDER_REPAIR', 'REPAIR_COMPLETED_PENDING_VERIFICATION', 'VERIFIED']
const csvExportLimit = 10000

function transaction(work) {
  return async (req, res) => {
    const session = await mongoose.startSession()
    let result
    try {
      await session.withTransaction(async () => { result = await work(req, session) })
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

function issueVisibility(user) {
  if (user.role === 'STUDENT') return { reporter: user._id }
  if (user.role === 'TECHNICIAN') {
    return { $or: [{ assignedTechnician: user._id }, { status: 'REPORTED', assignedTechnician: null }] }
  }
  if (user.role === 'LAB_ASSISTANT') return { status: 'REPAIR_COMPLETED_PENDING_VERIFICATION' }
  return {}
}

router.get('/',
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().isIn(issueStatuses),
  query('labId').optional().isMongoId().withMessage('Invalid laboratory identifier.'),
  validate,
  async (req, res) => {
    const page = Number(req.query.page || 1)
    const limit = Number(req.query.limit || 20)
    const filter = { $and: [issueVisibility(req.user)] }
    if (req.query.status) filter.$and.push({ status: req.query.status })
    if (req.query.labId) filter.$and.push({ lab: req.query.labId })
    const [items, total] = await Promise.all([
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
    const [items, total] = await Promise.all([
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
    return sendData(res, { items, total, page, limit })
  },
)

router.get('/export.csv',
  authorize('ADMIN'),
  query('status').optional().isIn(issueStatuses),
  query('labId').optional().isMongoId().withMessage('Invalid laboratory identifier.'),
  validate,
  async (req, res) => {
    const filter = {}
    if (req.query.status) filter.status = req.query.status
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
  body('labId').isMongoId().withMessage('Select a valid laboratory.'),
  body('equipmentId').isMongoId().withMessage('Select valid equipment.'),
  body('categoryId').isMongoId().withMessage('Select a fault category.'),
  body('description').isString().trim().isLength({ min: 8, max: 1200 }).withMessage('Describe the fault in 8–1200 characters.'),
  validate,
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
    const [issue] = await Issue.create([{
      ticketId,
      reporter: req.user._id,
      lab: lab._id,
      equipment: equipment._id,
      category: category._id,
      description: req.body.description,
      status: 'REPORTED',
    }], { session })
    await writeHistory(session, issue, req.user, null, 'REPORTED', 'Fault reported.')
    await writeAudit(session, req.user, 'ISSUE_REPORTED', issue, { equipment: equipment.assetTag })
    return { issue, status: 201, data: { id: issue.id, ticketId: issue.ticketId, status: issue.status } }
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
    const allowed = req.user.role === 'ADMIN'
      || (req.user.role === 'STUDENT' && String(issue.reporter._id) === String(req.user._id))
      || (req.user.role === 'TECHNICIAN' && (String(issue.assignedTechnician?._id) === String(req.user._id) || (!issue.assignedTechnician && issue.status === 'REPORTED')))
      || (req.user.role === 'LAB_ASSISTANT' && issue.status === 'REPAIR_COMPLETED_PENDING_VERIFICATION')
    if (!allowed) throw new AppError(403, 'You do not have permission to view this ticket.')
    const history = await IssueStatusHistory.find({ issue: issue._id }).populate('actor', 'name role').sort({ createdAt: 1 }).lean()
    return sendData(res, { ...issue, history })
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

export default router
