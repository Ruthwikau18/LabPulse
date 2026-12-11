import mongoose from 'mongoose'

const issueAssignmentSchema = new mongoose.Schema({
  issue: { type: mongoose.Schema.Types.ObjectId, ref: 'Issue', required: true, index: true },
  technician: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  assignedAt: { type: Date, default: Date.now },
}, { timestamps: true })

issueAssignmentSchema.index({ issue: 1, technician: 1 }, { unique: true })
export default mongoose.model('IssueAssignment', issueAssignmentSchema)
