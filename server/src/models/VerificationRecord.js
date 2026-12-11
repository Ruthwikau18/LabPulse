import mongoose from 'mongoose'

const verificationRecordSchema = new mongoose.Schema({
  issue: { type: mongoose.Schema.Types.ObjectId, ref: 'Issue', required: true, index: true },
  verifier: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  approved: { type: Boolean, required: true },
  reason: { type: String, trim: true, maxlength: 1200 },
  verifiedAt: { type: Date, default: Date.now },
}, { timestamps: true })

verificationRecordSchema.index({ verifiedAt: -1 })

export default mongoose.model('VerificationRecord', verificationRecordSchema)
