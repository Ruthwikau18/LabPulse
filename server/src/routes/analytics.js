import { Router } from 'express'
import Issue from '../models/Issue.js'
import Equipment from '../models/Equipment.js'
import { authenticate } from '../middleware/auth.js'
import { sendData } from '../utils/http.js'

const router = Router()
router.use(authenticate)

router.get('/summary', async (req, res) => {
  const issueScope = req.user.role === 'STUDENT'
    ? { reporter: req.user._id }
    : req.user.role === 'TECHNICIAN'
      ? { $or: [{ assignedTechnician: req.user._id }, { status: 'REPORTED', assignedTechnician: null }] }
      : req.user.role === 'LAB_ASSISTANT'
        ? { status: 'REPAIR_COMPLETED_PENDING_VERIFICATION' }
        : {}
  const now = new Date()
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const weekStart = new Date(todayUtc)
  weekStart.setUTCDate(weekStart.getUTCDate() - 6)
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))

  const [
    statusCounts,
    totalFaults,
    verifiedThisMonth,
    averageResolution,
    dailyReports,
    dailyResolutions,
    categoryCounts,
    labInventory,
  ] = await Promise.all([
    Issue.aggregate([{ $match: issueScope }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Issue.countDocuments(issueScope),
    Issue.countDocuments({ $and: [issueScope, { status: 'VERIFIED', verifiedAt: { $gte: monthStart } }] }),
    Issue.aggregate([
      { $match: { $and: [issueScope, { status: 'VERIFIED', verifiedAt: { $exists: true } }] } },
      { $group: { _id: null, hours: { $avg: { $divide: [{ $subtract: ['$verifiedAt', '$createdAt'] }, 3600000] } } } },
    ]),
    Issue.aggregate([
      { $match: { $and: [issueScope, { createdAt: { $gte: weekStart } }] } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'UTC' } }, count: { $sum: 1 } } },
    ]),
    Issue.aggregate([
      { $match: { $and: [issueScope, { status: 'VERIFIED', verifiedAt: { $gte: weekStart } }] } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$verifiedAt', timezone: 'UTC' } }, count: { $sum: 1 } } },
    ]),
    Issue.aggregate([
      { $match: issueScope },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $lookup: { from: 'faultcategories', localField: '_id', foreignField: '_id', as: 'category' } },
      { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
      { $project: { _id: 0, name: { $ifNull: ['$category.name', 'Other'] }, count: 1 } },
      { $sort: { count: -1, name: 1 } },
    ]),
    Equipment.aggregate([
      { $group: { _id: '$lab', total: { $sum: 1 }, available: { $sum: { $cond: [{ $eq: ['$status', 'AVAILABLE'] }, 1, 0] } } } },
      { $lookup: { from: 'labs', localField: '_id', foreignField: '_id', as: 'lab' } },
      { $unwind: { path: '$lab', preserveNullAndEmptyArrays: true } },
      { $project: { _id: 0, labId: '$_id', name: { $ifNull: ['$lab.name', 'Unassigned lab'] }, total: 1, available: 1 } },
      { $sort: { name: 1 } },
    ]),
  ])

  const counts = Object.fromEntries(statusCounts.map(({ _id, count }) => [_id, count]))
  const reportMap = new Map(dailyReports.map(({ _id, count }) => [_id, count]))
  const resolutionMap = new Map(dailyResolutions.map(({ _id, count }) => [_id, count]))
  const weeklyTrend = Array.from({ length: 7 }, (_unused, index) => {
    const date = new Date(weekStart)
    date.setUTCDate(date.getUTCDate() + index)
    const key = date.toISOString().slice(0, 10)
    return {
      day: new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(date),
      reported: reportMap.get(key) || 0,
      resolved: resolutionMap.get(key) || 0,
    }
  })
  const totalCategoryReports = categoryCounts.reduce((sum, item) => sum + item.count, 0)
  const categoryDistribution = categoryCounts.map((item) => ({
    ...item,
    percentage: totalCategoryReports ? Math.round((item.count / totalCategoryReports) * 100) : 0,
  }))

  return sendData(res, {
    totalFaults,
    openFaults: (counts.REPORTED || 0) + (counts.ACKNOWLEDGED || 0),
    underRepair: counts.UNDER_REPAIR || 0,
    pendingVerification: counts.REPAIR_COMPLETED_PENDING_VERIFICATION || 0,
    resolvedThisMonth: verifiedThisMonth,
    avgResolutionHours: averageResolution[0]?.hours == null ? null : Math.round(averageResolution[0].hours * 10) / 10,
    weeklyTrend,
    categoryDistribution,
    labHealth: labInventory,
  })
})

export default router
