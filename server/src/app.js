import express from 'express'
import mongoose from 'mongoose'
import cors from 'cors'
import helmet from 'helmet'
import { rateLimit } from 'express-rate-limit'
import authRoutes from './routes/auth.js'
import catalogRoutes from './routes/catalog.js'
import issueRoutes from './routes/issues.js'
import analyticsRoutes from './routes/analytics.js'
import auditLogRoutes from './routes/auditLogs.js'
import verificationHistoryRoutes from './routes/verificationHistory.js'
import siteRoutes from './routes/site.js'
import userRoutes from './routes/users.js'
import { AppError } from './utils/http.js'

const app = express()
const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean)

app.disable('x-powered-by')
app.use(helmet())
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true)
    return callback(new Error('Origin is not allowed by CORS.'))
  },
  credentials: true,
}))
app.use(express.json({ limit: '1mb' }))
app.use((req, _res, next) => {
  console.info(JSON.stringify({ level: 'info', method: req.method, path: req.path, at: new Date().toISOString() }))
  next()
})
app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 15, standardHeaders: 'draft-8', legacyHeaders: false }))
app.use('/api/auth/register', rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false }))
app.use('/api/contact', rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false }))

app.get('/health', (_req, res) => {
  const connected = mongoose.connection.readyState === 1
  return res.status(connected ? 200 : 503).json({ success: connected, data: { status: connected ? 'ok' : 'degraded', database: connected ? 'connected' : 'disconnected', timestamp: new Date().toISOString() } })
})
app.use('/api/auth', authRoutes)
app.use('/api', siteRoutes)
app.use('/api', catalogRoutes)
app.use('/api/issues', issueRoutes)
app.use('/api/analytics', analyticsRoutes)
app.use('/api/audit-logs', auditLogRoutes)
app.use('/api/verification-history', verificationHistoryRoutes)
app.use('/api/users', userRoutes)

app.use((_req, _res, next) => next(new AppError(404, 'The requested route was not found.')))
app.use((error, _req, res, _next) => {
  const status = error.status || (error.code === 11000 ? 409 : error.name === 'ValidationError' ? 400 : 500)
  if (status >= 500) console.error(JSON.stringify({ level: 'error', message: error.message, name: error.name, at: new Date().toISOString() }))
  return res.status(status).json({
    success: false,
    message: status >= 500 && process.env.NODE_ENV === 'production' ? 'An unexpected server error occurred.' : error.message,
  })
})

export default app
