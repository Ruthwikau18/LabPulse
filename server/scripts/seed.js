import 'dotenv/config'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import { connectDatabase } from '../src/config/db.js'
import User from '../src/models/User.js'
import Lab from '../src/models/Lab.js'
import Equipment from '../src/models/Equipment.js'
import FaultCategory from '../src/models/FaultCategory.js'
import Issue from '../src/models/Issue.js'
import IssueAssignment from '../src/models/IssueAssignment.js'
import RepairRecord from '../src/models/RepairRecord.js'
import VerificationRecord from '../src/models/VerificationRecord.js'
import IssueStatusHistory from '../src/models/IssueStatusHistory.js'

if (process.env.NODE_ENV === 'production') {
  throw new Error('The sample seed script is disabled in production.')
}
for (const key of ['SEED_ADMIN_EMAIL', 'SEED_ADMIN_PASSWORD', 'SEED_DEMO_PASSWORD']) {
  if (!process.env[key]) throw new Error(`${key} is required. Set development-only values before seeding.`)
}
if (process.env.SEED_ADMIN_PASSWORD.length < 12 || process.env.SEED_DEMO_PASSWORD.length < 12) {
  throw new Error('Seed passwords must be at least 12 characters.')
}

await connectDatabase()

const adminPasswordHash = await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD, 12)
const demoPasswordHash = await bcrypt.hash(process.env.SEED_DEMO_PASSWORD, 12)
const users = {}
for (const [role, email, name, passwordHash] of [
  ['ADMIN', process.env.SEED_ADMIN_EMAIL, 'Campus Administrator', adminPasswordHash],
  ['STUDENT', 'demo.student@labpulse.local', 'Jordan Lee', demoPasswordHash],
  ['TECHNICIAN', 'demo.technician@labpulse.local', 'Avery Morgan', demoPasswordHash],
  ['LAB_ASSISTANT', 'demo.assistant@labpulse.local', 'Taylor Chen', demoPasswordHash],
]) {
  const user = await User.findOneAndUpdate(
    { email: email.toLowerCase() },
    { $set: { name, email, role, passwordHash, active: true } },
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true },
  )
  users[role] = user
}

const labSeeds = [
  { name: 'Computer Lab 1', code: 'CL-01', building: 'Technology Hall' },
  { name: 'Computer Lab 2', code: 'CL-02', building: 'Technology Hall' },
  { name: 'Design Studio', code: 'DS-01', building: 'Creative Arts' },
]
const labs = []
for (const seed of labSeeds) {
  labs.push(await Lab.findOneAndUpdate({ code: seed.code }, { $setOnInsert: seed }, { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }))
}

const categories = []
for (const name of ['Hardware', 'Software', 'Network', 'Power', 'Display']) {
  categories.push(await FaultCategory.findOneAndUpdate({ name }, { $setOnInsert: { name } }, { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }))
}

const assets = []
for (let labIndex = 0; labIndex < labs.length; labIndex += 1) {
  for (let computer = 1; computer <= 10; computer += 1) {
    const assetTag = `DEMO-${labs[labIndex].code}-PC-${String(computer).padStart(2, '0')}`
    assets.push(await Equipment.findOneAndUpdate(
      { assetTag },
      { $setOnInsert: { name: `Computer ${computer}`, assetTag, type: 'Desktop computer', lab: labs[labIndex]._id, status: 'AVAILABLE' } },
      { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true },
    ))
  }
}
for (let index = 0; index < 10; index += 1) {
  const lab = labs[index % labs.length]
  const assetTag = `DEMO-${lab.code}-EQ-${String(index + 1).padStart(2, '0')}`
  assets.push(await Equipment.findOneAndUpdate(
    { assetTag },
    { $setOnInsert: { name: ['Projector', 'Network printer', 'Document camera'][index % 3], assetTag, type: 'Lab equipment', lab: lab._id, status: 'AVAILABLE' } },
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true },
  ))
}

const demoIssues = [
  { status: 'REPORTED', priority: 'HIGH', assetIndex: 0, ageDays: 1 },
  { status: 'ACKNOWLEDGED', priority: 'MEDIUM', assetIndex: 10, ageDays: 2 },
  { status: 'UNDER_REPAIR', priority: 'CRITICAL', assetIndex: 20, ageDays: 3 },
  { status: 'REPAIR_COMPLETED_PENDING_VERIFICATION', priority: 'MEDIUM', assetIndex: 1, ageDays: 4 },
  { status: 'VERIFIED', priority: 'LOW', assetIndex: 11, ageDays: 8 },
]
const equipmentState = {
  REPORTED: 'FAULTY',
  ACKNOWLEDGED: 'FAULTY',
  UNDER_REPAIR: 'UNDER_REPAIR',
  REPAIR_COMPLETED_PENDING_VERIFICATION: 'PENDING_VERIFICATION',
  VERIFIED: 'AVAILABLE',
}
for (let index = 0; index < demoIssues.length; index += 1) {
  const sample = demoIssues[index]
  const asset = assets[sample.assetIndex]
  const ticketId = `LP-DEMO-${String(index + 1).padStart(3, '0')}`
  const exists = await Issue.findOne({ ticketId })
  if (exists) continue
  const createdAt = new Date(Date.now() - sample.ageDays * 86400000)
  const technician = sample.status === 'REPORTED' ? null : users.TECHNICIAN._id
  const [issue] = await Issue.create([{
    ticketId,
    reporter: users.STUDENT._id,
    lab: asset.lab,
    equipment: asset._id,
    category: categories[index % categories.length]._id,
    description: 'Sample data for a local development walkthrough; not a real campus report.',
    priority: sample.priority,
    status: sample.status,
    assignedTechnician: technician,
    diagnosis: sample.status === 'REPORTED' || sample.status === 'ACKNOWLEDGED' ? undefined : 'Sample diagnosis recorded for the walkthrough.',
    repairAction: ['REPAIR_COMPLETED_PENDING_VERIFICATION', 'VERIFIED'].includes(sample.status) ? 'Sample repair action for the development walkthrough.' : undefined,
    verifiedAt: sample.status === 'VERIFIED' ? new Date(createdAt.getTime() + 2 * 3600000) : undefined,
    createdAt,
    updatedAt: createdAt,
  }])
  await Equipment.updateOne({ _id: asset._id }, { $set: { status: equipmentState[sample.status] } })
  await IssueStatusHistory.create({ issue: issue._id, actor: users.STUDENT._id, to: 'REPORTED', note: 'Sample development data.', createdAt })
  if (technician) {
    await IssueAssignment.create({ issue: issue._id, technician, assignedAt: createdAt })
    await IssueStatusHistory.create({ issue: issue._id, actor: technician, from: 'REPORTED', to: sample.status, note: 'Sample development workflow.', createdAt })
  }
  if (['REPAIR_COMPLETED_PENDING_VERIFICATION', 'VERIFIED'].includes(sample.status)) {
    await RepairRecord.create({ issue: issue._id, technician, diagnosis: issue.diagnosis, action: issue.repairAction, submittedAt: createdAt })
  }
  if (sample.status === 'VERIFIED') {
    await VerificationRecord.create({ issue: issue._id, verifier: users.LAB_ASSISTANT._id, approved: true, verifiedAt: issue.verifiedAt })
  }
}

console.info('Local sample data is ready (3 labs, 30 computers, 10 other items, 4 accounts, sample tickets).')
console.info('Administrator account is configured from the local seed environment.')
console.info('Demo emails: demo.student@labpulse.local, demo.technician@labpulse.local, demo.assistant@labpulse.local')
await mongoose.disconnect()
