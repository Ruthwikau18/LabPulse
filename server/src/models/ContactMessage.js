import mongoose from 'mongoose'

const contactMessageSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, lowercase: true, trim: true, maxlength: 254 },
  subject: { type: String, required: true, trim: true, maxlength: 140 },
  message: { type: String, required: true, trim: true, maxlength: 2000 },
  status: { type: String, enum: ['NEW', 'RESOLVED'], default: 'NEW', index: true },
}, { timestamps: true })

export default mongoose.model('ContactMessage', contactMessageSchema)
