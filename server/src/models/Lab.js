import mongoose from 'mongoose'

const labSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  code: { type: String, required: true, unique: true, uppercase: true, trim: true },
  building: { type: String, trim: true, maxlength: 100 },
  active: { type: Boolean, default: true },
}, { timestamps: true })

export default mongoose.model('Lab', labSchema)
