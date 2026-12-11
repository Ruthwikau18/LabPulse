import { Router } from 'express'
import { query } from 'express-validator'
import AuditLog from '../models/AuditLog.js'
import Issue from '../models/Issue.js'
import { authenticate, authorize } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { sendData } from '../utils/http.js'

const router = Router()
const auditActions = [
  'ISSUE_REPORTED',
  'ISSUE_CLAIMED',
  'REPAIR_STARTED',
  'REPAIR_SUBMITTED',
  'REPAIR_VERIFIED',
  'REPAIR_RETURNED',
  'ISSUE_DELETED',
  'EQUIPMENT_IMPORTED',
  'EQUIPMENT_CREATED',
  'EQUIPMENT_DELETED',
  'LAB_CREATED',
  'LAB_DELETED',
  'USER_REGISTERED',
  'USER_DELETED',
  'SITE_CONTENT_UPDATED',
]

router.use(authenticate, authorize('ADMIN'))

router.get('/',
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('action').optional().isIn(auditActions),
  validate,
  async (req, res) => {
    const page = Number(req.query.page || 1)
    const limit = Number(req.query.limit || 25)
    const filter = req.query.action ? { action: req.query.action } : {}
    const [entries, total] = await Promise.all([
      AuditLog.find(filter)
        .populate('actor', 'name role')
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('actor action entityType entityId metadata createdAt')
        .lean(),
      AuditLog.countDocuments(filter),
    ])
    const issueIds = entries.filter((entry) => entry.entityType === 'Issue').map((entry) => entry.entityId)
    const issues = issueIds.length
      ? await Issue.find({ _id: { $in: issueIds } }).select('ticketId').lean()
      : []
    const ticketIds = new Map(issues.map((issue) => [String(issue._id), issue.ticketId]))

    return sendData(res, {
      items: entries.map((entry) => ({
        ...entry,
        ticketId: entry.entityType === 'Issue' ? (ticketIds.get(String(entry.entityId)) || null) : null,
      })),
      total,
      page,
      limit,
    })
  },
)

export default router
