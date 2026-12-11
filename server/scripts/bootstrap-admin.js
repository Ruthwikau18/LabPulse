import 'dotenv/config'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { connectDatabase } from '../src/config/db.js'
import User from '../src/models/User.js'

const name = process.env.BOOTSTRAP_ADMIN_NAME?.trim()
const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase()
const password = process.env.BOOTSTRAP_ADMIN_PASSWORD

if (!name || !email || !password) {
  throw new Error('BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD are required.')
}
if (password.length < 16) throw new Error('The initial admin password must be at least 16 characters.')

try {
  await connectDatabase()
  const passwordHash = await bcrypt.hash(password, 12)
  const existing = await User.findOne({ email })
  if (existing) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('An account with the bootstrap email already exists; use the authenticated user-management API.')
    }
    existing.name = name
    existing.passwordHash = passwordHash
    existing.role = 'ADMIN'
    existing.active = true
    await existing.save()
    console.info(`Synced the administrator account for ${existing.email}. Remove bootstrap values from the environment now.`)
  } else {
    if (process.env.NODE_ENV === 'production') {
      const activeAdmin = await User.exists({ role: 'ADMIN', active: true })
      if (activeAdmin) throw new Error('An active administrator already exists; use the authenticated user-management API.')
    }
    const admin = await User.create({ name, email, passwordHash, role: 'ADMIN', active: true })
    console.info(`Created the initial administrator account for ${admin.email}. Remove bootstrap values from the environment now.`)
  }
} finally {
  await mongoose.disconnect()
}
