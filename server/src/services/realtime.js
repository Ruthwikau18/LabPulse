import { Server } from 'socket.io'
import User from '../models/User.js'

let io

export function attachRealtime(server, jwt) {
  const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean)
  io = new Server(server, {
    cors: { origin: allowedOrigins, credentials: true },
  })

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token
      if (!token) return next(new Error('Authentication required.'))
      const payload = jwt.verify(token, process.env.JWT_SECRET, { issuer: 'labpulse' })
      const user = await User.findById(payload.sub).select('role active')
      if (!user?.active || user.role !== payload.role) return next(new Error('This account is inactive or its permissions changed.'))
      socket.data.user = { id: payload.sub, role: user.role }
      return next()
    } catch (error) {
      if (error instanceof jwt.JsonWebTokenError) return next(new Error('Invalid or expired session.'))
      console.error(JSON.stringify({ level: 'error', message: 'Socket authentication failed.', error: error.message }))
      return next(new Error('Authentication could not be completed.'))
    }
  })

  io.on('connection', (socket) => {
    socket.join(`user:${socket.data.user.id}`)
    socket.join(`role:${socket.data.user.role}`)
  })
}

export function publishIssueUpdate(issue) {
  if (!io) return
  const update = { id: String(issue._id), ticketId: issue.ticketId, status: issue.status }
  const recipients = new Set([`role:ADMIN`, `user:${issue.reporter}`])
  if (issue.assignedTechnician) recipients.add(`user:${issue.assignedTechnician}`)
  if (issue.status === 'REPAIR_COMPLETED_PENDING_VERIFICATION') recipients.add('role:LAB_ASSISTANT')
  if (issue.status === 'REPORTED' && !issue.assignedTechnician) recipients.add('role:TECHNICIAN')
  for (const room of recipients) io.to(room).emit('issue:update', update)
}
