import mongoose from 'mongoose'

const siteContentSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, default: 'main' },
  brandTagline: { type: String, trim: true, maxlength: 140, default: 'Smart Campus Lab Fault & Repair Tracking' },
  heroTitle: { type: String, trim: true, maxlength: 180, default: 'Every lab fault tracked from report to verified fix.' },
  heroSubtitle: { type: String, trim: true, maxlength: 500, default: 'LabPulse replaces informal lab reporting with server-stamped tickets, atomic technician claims, and mandatory independent verification.' },
  aboutHeading: { type: String, trim: true, maxlength: 160, default: 'Built for accountable campus laboratories' },
  aboutBody: { type: String, trim: true, maxlength: 2000, default: 'Students report faulty workstations in seconds, technicians claim and document repairs without duplicate effort, and lab assistants independently verify equipment before it returns to service.' },
  contactEmail: { type: String, trim: true, maxlength: 160, default: 'support@labpulse.local' },
  contactPhone: { type: String, trim: true, maxlength: 60, default: '+91 80 4000 2026' },
  contactAddress: { type: String, trim: true, maxlength: 240, default: 'Block B, Engineering Campus' },
  supportHours: { type: String, trim: true, maxlength: 120, default: 'Mon – Sat, 8:30 AM – 5:30 PM' },
}, { timestamps: true })

export default mongoose.model('SiteContent', siteContentSchema)
