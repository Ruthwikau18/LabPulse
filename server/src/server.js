import 'dotenv/config'
import http from 'node:http'
import jwt from 'jsonwebtoken'
import app from './app.js'
import { connectDatabase } from './config/db.js'
import { attachRealtime } from './services/realtime.js'

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be set to a random value of at least 32 characters.')
}

const connection = await connectDatabase()
const server = http.createServer(app)
attachRealtime(server, jwt)

const port = Number(process.env.PORT || 5000)
server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(JSON.stringify({
      level: 'error',
      message: `Port ${port} is already in use. Stop the existing LabPulse server process or change PORT in server/.env.`,
    }))
    process.exit(1)
  }
  throw error
})
server.listen(port, () => {
  console.info(JSON.stringify({ level: 'info', message: `LabPulse API listening on ${port}`, database: connection.name }))
})

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(async () => {
      await connection.close()
      process.exit(0)
    })
  })
}
