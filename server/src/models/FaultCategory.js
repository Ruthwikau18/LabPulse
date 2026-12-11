import mongoose from 'mongoose'

const faultCategorySchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
  active: { type: Boolean, default: true },
}, { timestamps: true })

export default mongoose.model('FaultCategory', faultCategorySchema)
