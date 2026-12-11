import mongoose from 'mongoose'

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['STUDENT', 'TECHNICIAN', 'LAB_ASSISTANT', 'ADMIN'], required: true },
  active: { type: Boolean, default: true },
}, { timestamps: true })

userSchema.index({ role: 1, active: 1 })

export default mongoose.model('User', userSchema)
