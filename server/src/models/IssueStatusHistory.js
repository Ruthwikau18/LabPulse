import mongoose from 'mongoose'

const issueStatusHistorySchema = new mongoose.Schema({
  issue: { type: mongoose.Schema.Types.ObjectId, ref: 'Issue', required: true, index: true },
  from: { type: String },
  to: { type: String, required: true },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  note: { type: String, trim: true, maxlength: 1200 },
  createdAt: { type: Date, default: Date.now },
}, { versionKey: false })

export default mongoose.model('IssueStatusHistory', issueStatusHistorySchema)
