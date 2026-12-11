import test from 'node:test'
import assert from 'node:assert/strict'
import { assertVerificationAllowed, canViewIssue, getVerificationTransition } from './workflowRules.js'

test('approved repair returns equipment to service after verification', () => {
  assert.deepEqual(getVerificationTransition(true), {
    issueStatus: 'VERIFIED',
    equipmentStatus: 'AVAILABLE',
  })
})

test('rejected repair goes back to active repair', () => {
  assert.deepEqual(getVerificationTransition(false), {
    issueStatus: 'UNDER_REPAIR',
    equipmentStatus: 'UNDER_REPAIR',
  })
})

test('repair cannot be verified by its assigned technician', () => {
  const issue = { status: 'REPAIR_COMPLETED_PENDING_VERIFICATION', assignedTechnician: 'tech-1' }
  assert.throws(() => assertVerificationAllowed(issue, 'tech-1'), { status: 403 })
  assert.doesNotThrow(() => assertVerificationAllowed(issue, 'assistant-1'))
})

test('a ticket outside verification cannot be approved', () => {
  assert.throws(
    () => assertVerificationAllowed({ status: 'UNDER_REPAIR', assignedTechnician: 'tech-1' }, 'assistant-1'),
    { status: 409 },
  )
})

test('canViewIssue enforces strict role and ownership boundaries', () => {
  const ownIssue = { reporter: 'student-1', assignedTechnician: 'tech-1', status: 'UNDER_REPAIR' }
  const openQueueIssue = { reporter: 'student-2', assignedTechnician: null, status: 'REPORTED' }
  const pendingVerifyIssue = { reporter: 'student-2', assignedTechnician: 'tech-1', status: 'REPAIR_COMPLETED_PENDING_VERIFICATION' }

  // Students only see their own issues
  assert.equal(canViewIssue(ownIssue, { _id: 'student-1', role: 'STUDENT' }), true)
  assert.equal(canViewIssue(openQueueIssue, { _id: 'student-1', role: 'STUDENT' }), false)

  // Technicians see claimable REPORTED issues or their own assigned work
  assert.equal(canViewIssue(openQueueIssue, { _id: 'tech-2', role: 'TECHNICIAN' }), true)
  assert.equal(canViewIssue(ownIssue, { _id: 'tech-1', role: 'TECHNICIAN' }), true)
  assert.equal(canViewIssue(ownIssue, { _id: 'tech-2', role: 'TECHNICIAN' }), false)

  // Lab assistants see pending verification and verified tickets only
  assert.equal(canViewIssue(pendingVerifyIssue, { _id: 'assistant-1', role: 'LAB_ASSISTANT' }), true)
  assert.equal(canViewIssue(openQueueIssue, { _id: 'assistant-1', role: 'LAB_ASSISTANT' }), false)

  // Admins see all tickets
  assert.equal(canViewIssue(ownIssue, { _id: 'admin-1', role: 'ADMIN' }), true)
})
