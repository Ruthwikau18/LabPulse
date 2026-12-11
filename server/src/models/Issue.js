import mongoose from 'mongoose'

const issueSchema = new mongoose.Schema({
  ticketId: { type: String, required: true, unique: true, index: true },
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  lab: { type: mongoose.Schema.Types.ObjectId, ref: 'Lab', required: true, index: true },
  equipment: { type: mongoose.Schema.Types.ObjectId, ref: 'Equipment', required: true, index: true },
  category: { type: mongoose.Schema.Types.ObjectId, ref: 'FaultCategory', required: true },
  description: { type: String, required: true, trim: true, maxlength: 1200 },
  priority: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], default: 'MEDIUM', index: true },
  attachment: {
    filename: { type: String, trim: true },
    originalName: { type: String, trim: true, maxlength: 200 },
    mimeType: { type: String, trim: true, maxlength: 80 },
    size: { type: Number },
  },
  status: { type: String, enum: ['REPORTED', 'ACKNOWLEDGED', 'UNDER_REPAIR', 'REPAIR_COMPLETED_PENDING_VERIFICATION', 'VERIFIED'], default: 'REPORTED', index: true },
  assignedTechnician: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  diagnosis: { type: String, trim: true, maxlength: 1200 },
  repairAction: { type: String, trim: true, maxlength: 1600 },
  verifiedAt: { type: Date },
}, { timestamps: true })

issueSchema.index({ status: 1, createdAt: -1 })
issueSchema.index({ priority: 1, createdAt: -1 })
issueSchema.index({ lab: 1, status: 1 })
issueSchema.index({ equipment: 1, category: 1 })

export default mongoose.model('Issue', issueSchema)
