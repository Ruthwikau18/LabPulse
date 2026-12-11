import { Router } from 'express'
import { query } from 'express-validator'
import Issue from '../models/Issue.js'
import VerificationRecord from '../models/VerificationRecord.js'
import { authenticate, authorize } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { sendData } from '../utils/http.js'

const router = Router()

router.use(authenticate, authorize('ADMIN', 'LAB_ASSISTANT'))

router.get('/',
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 50 }),
  query('outcome').optional().isIn(['approved', 'returned']),
  validate,
  async (req, res) => {
    const page = Number(req.query.page || 1)
    const limit = Number(req.query.limit || 10)
    const filter = req.query.outcome
      ? { approved: req.query.outcome === 'approved' }
      : {}
    const [records, total] = await Promise.all([
      VerificationRecord.find(filter)
        .populate('verifier', 'name role')
        .sort({ verifiedAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('issue verifier approved reason verifiedAt')
        .lean(),
      VerificationRecord.countDocuments(filter),
    ])
    const issueIds = records.map((record) => record.issue)
    const issues = issueIds.length
      ? await Issue.find({ _id: { $in: issueIds } })
        .select('ticketId equipment lab')
        .populate('equipment', 'name assetTag')
        .populate('lab', 'name code')
        .lean()
      : []
    const issueById = new Map(issues.map((issue) => [String(issue._id), issue]))

    return sendData(res, {
      items: records.map((record) => ({
        ...record,
        issue: issueById.get(String(record.issue)) || null,
      })),
      total,
      page,
      limit,
    })
  },
)

export default router
