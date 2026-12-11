import mongoose from 'mongoose'

const repairRecordSchema = new mongoose.Schema({
  issue: { type: mongoose.Schema.Types.ObjectId, ref: 'Issue', required: true, index: true },
  technician: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  diagnosis: { type: String, required: true, trim: true, maxlength: 1200 },
  action: { type: String, required: true, trim: true, maxlength: 1600 },
  submittedAt: { type: Date, default: Date.now },
}, { timestamps: true })

export default mongoose.model('RepairRecord', repairRecordSchema)
