import 'dotenv/config'
import http from 'node:http'
import jwt from 'jsonwebtoken'
import mongoose from 'mongoose'
import app from './app.js'
import { connectDatabase } from './config/db.js'
import { attachRealtime } from './services/realtime.js'

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must be set to a random value of at least 32 characters.')
}
if (!process.env.MONGODB_URI) {
  throw new Error('MONGODB_URI is required before the API can start.')
}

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

server.listen(port, '0.0.0.0', () => {
  console.info(JSON.stringify({ level: 'info', message: `LabPulse API listening on ${port}` }))
})

async function connectWithRetry() {
  try {
    const connection = await connectDatabase()
    console.info(JSON.stringify({ level: 'info', message: 'Connected to MongoDB', database: connection.name }))
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      message: 'MongoDB connection failed; retrying in 5s. Check MONGODB_URI and Atlas Network Access.',
      error: error.message,
    }))
    setTimeout(connectWithRetry, 5000)
  }
}

void connectWithRetry()

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(async () => {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.connection.close()
      }
      process.exit(0)
    })
  })
}
