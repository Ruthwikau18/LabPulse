import test from 'node:test'
import assert from 'node:assert/strict'
import { assertVerificationAllowed, getVerificationTransition } from './workflowRules.js'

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
