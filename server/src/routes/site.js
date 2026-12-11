import { Router } from 'express'
import { body, param } from 'express-validator'
import mongoose from 'mongoose'
import AuditLog from '../models/AuditLog.js'
import ContactMessage from '../models/ContactMessage.js'
import Equipment from '../models/Equipment.js'
import Lab from '../models/Lab.js'
import SiteContent from '../models/SiteContent.js'
import { authenticate, authorize } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { AppError, sendData } from '../utils/http.js'

const router = Router()

const defaultSiteContent = {
  brandTagline: 'Smart Campus Lab Fault & Repair Tracking',
  heroTitle: 'Every lab fault tracked from report to verified fix.',
  heroSubtitle: 'LabPulse replaces informal lab reporting with server-stamped tickets, atomic technician claims, and mandatory independent verification.',
  aboutHeading: 'Built for accountable campus laboratories',
  aboutBody: 'Students report faulty workstations in seconds, technicians claim and document repairs without duplicate effort, and lab assistants independently verify equipment before it returns to service.',
  contactEmail: 'support@labpulse.local',
  contactPhone: '+91 80 4000 2026',
  contactAddress: 'Block B, Engineering Campus',
  supportHours: 'Mon – Sat, 8:30 AM – 5:30 PM',
}

router.get('/site', async (_req, res) => {
  if (mongoose.connection.readyState !== 1) {
    return sendData(res, { content: defaultSiteContent, stats: { activeLabs: 0, totalEquipment: 0, availableEquipment: 0 } })
  }
  const [doc, activeLabs, totalEquipment, availableEquipment] = await Promise.all([
    SiteContent.findOneAndUpdate(
      { key: 'main' },
      { $setOnInsert: { key: 'main', ...defaultSiteContent } },
      { upsert: true, returnDocument: 'after' },
    ).lean(),
    Lab.countDocuments({ active: true }),
    Equipment.countDocuments(),
    Equipment.countDocuments({ status: 'AVAILABLE' }),
  ])
  return sendData(res, {
    content: doc || defaultSiteContent,
    stats: { activeLabs, totalEquipment, availableEquipment },
  })
})

router.patch('/site',
  authenticate,
  authorize('ADMIN'),
  body('brandTagline').optional().isString().trim().isLength({ min: 4, max: 140 }),
  body('heroTitle').optional().isString().trim().isLength({ min: 6, max: 180 }),
  body('heroSubtitle').optional().isString().trim().isLength({ min: 10, max: 500 }),
  body('aboutHeading').optional().isString().trim().isLength({ min: 4, max: 160 }),
  body('aboutBody').optional().isString().trim().isLength({ min: 15, max: 2000 }),
  body('contactEmail').optional().isEmail().normalizeEmail(),
  body('contactPhone').optional().isString().trim().isLength({ min: 4, max: 60 }),
  body('contactAddress').optional().isString().trim().isLength({ min: 4, max: 240 }),
  body('supportHours').optional().isString().trim().isLength({ min: 4, max: 120 }),
  validate,
  async (req, res) => {
    const allowedFields = [
      'brandTagline', 'heroTitle', 'heroSubtitle', 'aboutHeading', 'aboutBody',
      'contactEmail', 'contactPhone', 'contactAddress', 'supportHours',
    ]
    const updates = {}
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) updates[field] = req.body[field]
    }
    const content = await SiteContent.findOneAndUpdate(
      { key: 'main' },
      { $set: updates, $setOnInsert: { key: 'main' } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    ).lean()
    await AuditLog.create({
      actor: req.user._id,
      action: 'SITE_CONTENT_UPDATED',
      entityType: 'SiteContent',
      entityId: content._id,
      metadata: { fields: Object.keys(updates) },
    })
    return sendData(res, content)
  },
)

router.post('/contact',
  body('name').isString().trim().isLength({ min: 2, max: 100 }).withMessage('Enter your name (2–100 characters).'),
  body('email').isEmail().withMessage('Enter a valid email address.').normalizeEmail(),
  body('subject').isString().trim().isLength({ min: 3, max: 140 }).withMessage('Enter a subject (3–140 characters).'),
  body('message').isString().trim().isLength({ min: 10, max: 2000 }).withMessage('Enter a message (10–2000 characters).'),
  validate,
  async (req, res) => {
    const inquiry = await ContactMessage.create({
      name: req.body.name,
      email: req.body.email,
      subject: req.body.subject,
      message: req.body.message,
    })
    return sendData(res, { id: inquiry.id, status: inquiry.status, createdAt: inquiry.createdAt }, 201)
  },
)

router.get('/contact', authenticate, authorize('ADMIN'), async (_req, res) => {
  const items = await ContactMessage.find().sort({ createdAt: -1 }).limit(100).lean()
  return sendData(res, { items })
})

router.patch('/contact/:id',
  authenticate,
  authorize('ADMIN'),
  param('id').isMongoId(),
  body('status').isIn(['NEW', 'RESOLVED']),
  validate,
  async (req, res) => {
    const item = await ContactMessage.findByIdAndUpdate(
      req.params.id,
      { $set: { status: req.body.status } },
      { returnDocument: 'after' },
    ).lean()
    if (!item) throw new AppError(404, 'Contact inquiry not found.')
    return sendData(res, item)
  },
)

router.delete('/contact/:id',
  authenticate,
  authorize('ADMIN'),
  param('id').isMongoId(),
  validate,
  async (req, res) => {
    const deleted = await ContactMessage.findByIdAndDelete(req.params.id)
    if (!deleted) throw new AppError(404, 'Contact inquiry not found.')
    return sendData(res, { deleted: true, id: req.params.id })
  },
)

export default router
