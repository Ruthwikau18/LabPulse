import 'dotenv/config'
import mongoose from 'mongoose'

const missing = []
for (const key of ['MONGODB_URI', 'JWT_SECRET', 'CLIENT_ORIGIN']) {
  if (!process.env[key]) missing.push(key)
}
if (missing.length) {
  throw new Error(`Missing deployment environment values: ${missing.join(', ')}`)
}
if (process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters.')
}
if (!process.env.MONGODB_URI.startsWith('mongodb://') && !process.env.MONGODB_URI.startsWith('mongodb+srv://')) {
  throw new Error('MONGODB_URI must be a MongoDB or MongoDB SRV connection string.')
}
const origins = process.env.CLIENT_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean)
if (!origins.length) throw new Error('CLIENT_ORIGIN must contain at least one origin.')
for (const origin of origins) {
  if (origin.endsWith('/')) throw new Error(`CLIENT_ORIGIN entries must not end with a slash: ${origin}`)
  try {
    const url = new URL(origin)
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('invalid protocol')
  } catch {
    throw new Error(`CLIENT_ORIGIN contains an invalid origin: ${origin}`)
  }
}

try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 })
  console.info(JSON.stringify({
    status: 'ok',
    database: mongoose.connection.name,
    originCount: origins.length,
  }))
} finally {
  await mongoose.disconnect()
}
