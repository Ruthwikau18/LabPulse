import test from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import app from '../app.js'

test('health endpoint reports an unavailable database instead of a false healthy state', async () => {
  const response = await request(app).get('/health')
  assert.equal(response.status, 503)
  assert.equal(response.body.data.database, 'disconnected')
})

test('issue routes reject anonymous requests', async () => {
  const response = await request(app).get('/api/issues')
  assert.equal(response.status, 401)
  assert.equal(response.body.success, false)
})

test('profile updates reject anonymous requests', async () => {
  const response = await request(app).patch('/api/auth/profile').send({ name: 'Jordan Lee' })
  assert.equal(response.status, 401)
  assert.equal(response.body.success, false)
})

test('password changes reject anonymous requests', async () => {
  const response = await request(app).patch('/api/auth/password').send({
    currentPassword: 'OldPassword123!',
    newPassword: 'NewPassword456!',
    confirmPassword: 'NewPassword456!',
  })
  assert.equal(response.status, 401)
  assert.equal(response.body.success, false)
})

test('administrator password resets reject anonymous requests', async () => {
  const response = await request(app).patch('/api/users/507f1f77bcf86cd799439011/password').send({ password: 'TemporaryPassword123!' })
  assert.equal(response.status, 401)
  assert.equal(response.body.success, false)
})

test('administrator account edits reject anonymous requests', async () => {
  const response = await request(app).patch('/api/users/507f1f77bcf86cd799439011').send({ role: 'TECHNICIAN' })
  assert.equal(response.status, 401)
  assert.equal(response.body.success, false)
})

test('technician work history rejects anonymous requests', async () => {
  const response = await request(app).get('/api/issues/my-work')
  assert.equal(response.status, 401)
  assert.equal(response.body.success, false)
})

test('laboratory management route rejects anonymous requests', async () => {
  const response = await request(app).get('/api/labs/manage')
  assert.equal(response.status, 401)
  assert.equal(response.body.success, false)
})

test('category management route rejects anonymous requests', async () => {
  const response = await request(app).get('/api/fault-categories/manage')
  assert.equal(response.status, 401)
  assert.equal(response.body.success, false)
})

test('ticket CSV export rejects anonymous requests', async () => {
  const response = await request(app).get('/api/issues/export.csv')
  assert.equal(response.status, 401)
  assert.equal(response.body.success, false)
})

test('audit log rejects anonymous requests', async () => {
  const response = await request(app).get('/api/audit-logs')
  assert.equal(response.status, 401)
  assert.equal(response.body.success, false)
})

test('verification history rejects anonymous requests', async () => {
  const response = await request(app).get('/api/verification-history')
  assert.equal(response.status, 401)
  assert.equal(response.body.success, false)
})

test('unknown routes return the standard API error format', async () => {
  const response = await request(app).get('/api/not-a-route')
  assert.equal(response.status, 404)
  assert.equal(response.body.success, false)
  assert.equal(typeof response.body.message, 'string')
})
