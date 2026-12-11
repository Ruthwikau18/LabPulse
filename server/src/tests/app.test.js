import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import app from '../app.js'
import Issue from '../models/Issue.js'
import User from '../models/User.js'

const TEST_JWT_SECRET = 'labpulse-test-secret-with-more-than-32-characters'

function makeToken(id, role) {
  process.env.JWT_SECRET = TEST_JWT_SECRET
  return jwt.sign({ sub: id, role }, TEST_JWT_SECRET, { expiresIn: '1h', issuer: 'labpulse' })
}

function mockAuthenticatedUser(id, role) {
  return mock.method(User, 'findById', () => ({
    select: async () => ({ _id: id, id, name: `${role} User`, email: `${role.toLowerCase()}@example.local`, role, active: true }),
  }))
}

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

test('invalid JWT bearer token is rejected with 401', async () => {
  process.env.JWT_SECRET = TEST_JWT_SECRET
  const response = await request(app)
    .get('/api/issues')
    .set('Authorization', 'Bearer not-a-valid-token')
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

test('student is forbidden from admin user, export, audit, and equipment import routes', async (t) => {
  const userMock = mockAuthenticatedUser('507f1f77bcf86cd799439011', 'STUDENT')
  t.after(() => userMock.mock.restore())
  const token = makeToken('507f1f77bcf86cd799439011', 'STUDENT')

  for (const [method, url] of [
    ['get', '/api/users'],
    ['get', '/api/audit-logs'],
    ['get', '/api/issues/export.csv'],
    ['get', '/api/equipment/template.csv'],
    ['post', '/api/equipment/import'],
  ]) {
    const response = await request(app)[method](url).set('Authorization', `Bearer ${token}`)
    assert.equal(response.status, 403, `${method.toUpperCase()} ${url} should return 403 for STUDENT`)
  }
})

test('technician is forbidden from verifying a repair', async (t) => {
  const userMock = mockAuthenticatedUser('507f1f77bcf86cd799439022', 'TECHNICIAN')
  t.after(() => userMock.mock.restore())
  const token = makeToken('507f1f77bcf86cd799439022', 'TECHNICIAN')

  const response = await request(app)
    .post('/api/issues/507f1f77bcf86cd799439099/verify')
    .set('Authorization', `Bearer ${token}`)
    .send({ approved: true })
  assert.equal(response.status, 403)
})

test('student cannot view another student ticket or its uploaded attachment', async (t) => {
  const userMock = mockAuthenticatedUser('507f1f77bcf86cd799439011', 'STUDENT')
  const issueMock = mock.method(Issue, 'findById', () => {
    const chain = {
      populate() { return chain },
      select() { return chain },
      lean: async () => ({
        _id: '507f1f77bcf86cd799439099',
        reporter: { _id: '507f1f77bcf86cd799439088', name: 'Another Student' },
        status: 'REPORTED',
        attachment: { filename: 'sample.jpg', mimeType: 'image/jpeg' },
      }),
    }
    return chain
  })
  t.after(() => {
    userMock.mock.restore()
    issueMock.mock.restore()
  })
  const token = makeToken('507f1f77bcf86cd799439011', 'STUDENT')

  const ticketRes = await request(app)
    .get('/api/issues/507f1f77bcf86cd799439099')
    .set('Authorization', `Bearer ${token}`)
  assert.equal(ticketRes.status, 403)

  const attachmentRes = await request(app)
    .get('/api/issues/507f1f77bcf86cd799439099/attachment')
    .set('Authorization', `Bearer ${token}`)
  assert.equal(attachmentRes.status, 403)
})

test('fault reporting validates priority enum and rejects unsupported image uploads', async (t) => {
  const userMock = mockAuthenticatedUser('507f1f77bcf86cd799439011', 'STUDENT')
  t.after(() => userMock.mock.restore())
  const token = makeToken('507f1f77bcf86cd799439011', 'STUDENT')

  const badPriorityRes = await request(app)
    .post('/api/issues')
    .set('Authorization', `Bearer ${token}`)
    .send({
      labId: '507f1f77bcf86cd799439012',
      equipmentId: '507f1f77bcf86cd799439013',
      categoryId: '507f1f77bcf86cd799439014',
      priority: 'URGENT',
      description: 'The workstation monitor flickers intermittently.',
    })
  assert.equal(badPriorityRes.status, 400)

  const badFileRes = await request(app)
    .post('/api/issues')
    .set('Authorization', `Bearer ${token}`)
    .attach('image', Buffer.from('not an image'), { filename: 'script.txt', contentType: 'text/plain' })
  assert.equal(badFileRes.status, 400)
  assert.match(badFileRes.body.message, /JPG, PNG, or WebP/i)
})

test('admin can download the equipment CSV template and invalid CSV imports are rejected', async (t) => {
  const userMock = mockAuthenticatedUser('507f1f77bcf86cd799439001', 'ADMIN')
  t.after(() => userMock.mock.restore())
  const token = makeToken('507f1f77bcf86cd799439001', 'ADMIN')

  const templateRes = await request(app)
    .get('/api/equipment/template.csv')
    .set('Authorization', `Bearer ${token}`)
  assert.equal(templateRes.status, 200)
  assert.match(templateRes.headers['content-type'], /text\/csv/i)
  assert.match(templateRes.text, /assetTag/)

  const badImportRes = await request(app)
    .post('/api/equipment/import')
    .set('Authorization', `Bearer ${token}`)
    .send({ csv: 'only_header_no_rows' })
  assert.equal(badImportRes.status, 400)
})

test('public site endpoint returns content and contact form validates input', async () => {
  const siteRes = await request(app).get('/api/site')
  assert.equal(siteRes.status, 200)
  assert.equal(siteRes.body.success, true)
  assert.equal(typeof siteRes.body.data.content.heroTitle, 'string')

  const badContactRes = await request(app).post('/api/contact').send({ name: 'A', email: 'bad', subject: 'Hi', message: 'short' })
  assert.equal(badContactRes.status, 400)
})

test('registration validates input and login enforces separate user and admin portals', async (t) => {
  const badRegRes = await request(app).post('/api/auth/register').send({ name: 'Test User', email: 'test@campus.edu', password: '123' })
  assert.equal(badRegRes.status, 400)

  const passwordHash = await bcrypt.hash('ValidPass123!', 10)
  const findOneMock = mock.method(User, 'findOne', (query) => ({
    select: async () => {
      if (query.email === 'admin@campus.edu') return { id: 'admin-1', name: 'Admin', email: 'admin@campus.edu', role: 'ADMIN', active: true, passwordHash }
      if (query.email === 'student@campus.edu') return { id: 'stu-1', name: 'Student', email: 'student@campus.edu', role: 'STUDENT', active: true, passwordHash }
      return null
    },
  }))
  t.after(() => findOneMock.mock.restore())

  const adminInUserPortal = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@campus.edu', password: 'ValidPass123!', portal: 'user' })
  assert.equal(adminInUserPortal.status, 403)

  const studentInAdminPortal = await request(app)
    .post('/api/auth/login')
    .send({ email: 'student@campus.edu', password: 'ValidPass123!', portal: 'admin' })
  assert.equal(studentInAdminPortal.status, 403)
})

test('student cannot modify site content, view inquiries, or delete any resources', async (t) => {
  const userMock = mockAuthenticatedUser('507f1f77bcf86cd799439011', 'STUDENT')
  t.after(() => userMock.mock.restore())
  const token = makeToken('507f1f77bcf86cd799439011', 'STUDENT')

  for (const [method, url] of [
    ['patch', '/api/site'],
    ['get', '/api/contact'],
    ['delete', '/api/contact/507f1f77bcf86cd799439055'],
    ['delete', '/api/users/507f1f77bcf86cd799439055'],
    ['delete', '/api/labs/507f1f77bcf86cd799439055'],
    ['delete', '/api/equipment/507f1f77bcf86cd799439055'],
    ['delete', '/api/fault-categories/507f1f77bcf86cd799439055'],
    ['delete', '/api/issues/507f1f77bcf86cd799439055'],
  ]) {
    const response = await request(app)[method](url).set('Authorization', `Bearer ${token}`)
    assert.equal(response.status, 403, `${method.toUpperCase()} ${url} must return 403 for STUDENT`)
  }
})
