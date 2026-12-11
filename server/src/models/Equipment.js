import mongoose from 'mongoose'

const equipmentSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  assetTag: { type: String, required: true, unique: true, uppercase: true, trim: true },
  type: { type: String, default: 'Computer', trim: true, maxlength: 80 },
  lab: { type: mongoose.Schema.Types.ObjectId, ref: 'Lab', required: true, index: true },
  status: { type: String, enum: ['AVAILABLE', 'FAULTY', 'UNDER_REPAIR', 'PENDING_VERIFICATION'], default: 'AVAILABLE', index: true },
  notes: { type: String, trim: true, maxlength: 500 },
}, { timestamps: true })

export default mongoose.model('Equipment', equipmentSchema)
