import { Router } from 'express'
import mongoose from 'mongoose'
import { query } from 'express-validator'
import Issue from '../models/Issue.js'
import Equipment from '../models/Equipment.js'
import { authenticate } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { sendData } from '../utils/http.js'

const router = Router()
router.use(authenticate)

router.get('/summary',
  query('labId').optional().isMongoId().withMessage('Invalid laboratory identifier.'),
  validate,
  async (req, res) => {
    const baseScope = req.user.role === 'STUDENT'
      ? { reporter: req.user._id }
      : req.user.role === 'TECHNICIAN'
        ? { $or: [{ assignedTechnician: req.user._id }, { status: 'REPORTED', assignedTechnician: null }] }
        : req.user.role === 'LAB_ASSISTANT'
          ? { status: { $in: ['REPAIR_COMPLETED_PENDING_VERIFICATION', 'VERIFIED'] } }
          : {}
    const issueScope = req.query.labId && ['ADMIN', 'LAB_ASSISTANT'].includes(req.user.role)
      ? { $and: [baseScope, { lab: new mongoose.Types.ObjectId(req.query.labId) }] }
      : baseScope

    const now = new Date()
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
    const weekStart = new Date(todayUtc)
    weekStart.setUTCDate(weekStart.getUTCDate() - 6)
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))

    const [
      statusCounts,
      priorityCounts,
      totalFaults,
      verifiedThisMonth,
      downtimeStats,
      dailyReports,
      dailyResolutions,
      categoryCounts,
      labInventory,
      repeatFaults,
      topDowntimeEquipment,
    ] = await Promise.all([
      Issue.aggregate([{ $match: issueScope }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      Issue.aggregate([{ $match: issueScope }, { $group: { _id: { $ifNull: ['$priority', 'MEDIUM'] }, count: { $sum: 1 } } }]),
      Issue.countDocuments(issueScope),
      Issue.countDocuments({ $and: [issueScope, { status: 'VERIFIED', verifiedAt: { $gte: monthStart } }] }),
      Issue.aggregate([
        { $match: { $and: [issueScope, { status: 'VERIFIED', verifiedAt: { $exists: true, $ne: null } }] } },
        {
          $group: {
            _id: null,
            avgHours: { $avg: { $divide: [{ $subtract: ['$verifiedAt', '$createdAt'] }, 3600000] } },
            totalHours: { $sum: { $divide: [{ $subtract: ['$verifiedAt', '$createdAt'] }, 3600000] } },
          },
        },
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
      Issue.aggregate([
        { $match: issueScope },
        {
          $group: {
            _id: { equipment: '$equipment', category: '$category' },
            count: { $sum: 1 },
            lastReportedAt: { $max: '$createdAt' },
          },
        },
        { $match: { count: { $gte: 2 } } },
        { $sort: { count: -1, lastReportedAt: -1 } },
        { $limit: 10 },
        { $lookup: { from: 'equipment', localField: '_id.equipment', foreignField: '_id', as: 'equipment' } },
        { $unwind: { path: '$equipment', preserveNullAndEmptyArrays: true } },
        { $lookup: { from: 'labs', localField: 'equipment.lab', foreignField: '_id', as: 'lab' } },
        { $unwind: { path: '$lab', preserveNullAndEmptyArrays: true } },
        { $lookup: { from: 'faultcategories', localField: '_id.category', foreignField: '_id', as: 'category' } },
        { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 0,
            equipmentId: '$_id.equipment',
            equipmentName: { $ifNull: ['$equipment.name', 'Unknown equipment'] },
            assetTag: { $ifNull: ['$equipment.assetTag', '—'] },
            labName: { $ifNull: ['$lab.name', '—'] },
            categoryName: { $ifNull: ['$category.name', 'Other'] },
            count: 1,
            lastReportedAt: 1,
          },
        },
      ]),
      Issue.aggregate([
        { $match: { $and: [issueScope, { status: 'VERIFIED', verifiedAt: { $exists: true, $ne: null } }] } },
        {
          $group: {
            _id: '$equipment',
            downtimeHours: { $sum: { $divide: [{ $subtract: ['$verifiedAt', '$createdAt'] }, 3600000] } },
            incidents: { $sum: 1 },
          },
        },
        { $sort: { downtimeHours: -1 } },
        { $limit: 5 },
        { $lookup: { from: 'equipment', localField: '_id', foreignField: '_id', as: 'equipment' } },
        { $unwind: { path: '$equipment', preserveNullAndEmptyArrays: true } },
        { $lookup: { from: 'labs', localField: 'equipment.lab', foreignField: '_id', as: 'lab' } },
        { $unwind: { path: '$lab', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            _id: 0,
            equipmentId: '$_id',
            equipmentName: { $ifNull: ['$equipment.name', 'Unknown equipment'] },
            assetTag: { $ifNull: ['$equipment.assetTag', '—'] },
            labName: { $ifNull: ['$lab.name', '—'] },
            downtimeHours: { $round: ['$downtimeHours', 1] },
            incidents: 1,
          },
        },
      ]),
    ])

    const counts = Object.fromEntries(statusCounts.map(({ _id, count }) => [_id, count]))
    const priorityMap = Object.fromEntries(priorityCounts.map(({ _id, count }) => [_id, count]))
    const priorityDistribution = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].map((priority) => ({
      priority,
      count: priorityMap[priority] || 0,
    }))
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

    const avgHours = downtimeStats[0]?.avgHours == null ? null : Math.round(downtimeStats[0].avgHours * 10) / 10
    const totalDowntimeHours = downtimeStats[0]?.totalHours == null ? 0 : Math.round(downtimeStats[0].totalHours * 10) / 10

    return sendData(res, {
      totalFaults,
      openFaults: (counts.REPORTED || 0) + (counts.ACKNOWLEDGED || 0),
      underRepair: counts.UNDER_REPAIR || 0,
      pendingVerification: counts.REPAIR_COMPLETED_PENDING_VERIFICATION || 0,
      resolvedThisMonth: verifiedThisMonth,
      avgResolutionHours: avgHours,
      avgDowntimeHours: avgHours,
      totalDowntimeHours,
      weeklyTrend,
      categoryDistribution,
      priorityDistribution,
      labHealth: labInventory,
      repeatFaults,
      topDowntimeEquipment,
    })
  },
)

export default router
