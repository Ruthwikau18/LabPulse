import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from './App.jsx'
import api from './services/api.js'

vi.mock('./services/api.js', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
  getErrorMessage: (error) => error.response?.data?.message || error.message,
}))

vi.mock('socket.io-client', () => ({
  io: () => ({ on: vi.fn(), off: vi.fn(), disconnect: vi.fn() }),
}))

const values = new Map()
const storage = {
  getItem: (key) => values.get(key) || null,
  setItem: (key, value) => values.set(key, String(value)),
  removeItem: (key) => values.delete(key),
  clear: () => values.clear(),
}

function renderApp(initialEntries = ['/']) {
  return render(<MemoryRouter initialEntries={initialEntries}><App /></MemoryRouter>)
}

describe('LabPulse sign-in', () => {
  beforeEach(() => {
    values.clear()
    vi.stubGlobal('localStorage', storage)
    api.get.mockReset()
    api.post.mockReset()
    api.patch.mockReset()
    api.delete.mockReset()
    api.get.mockImplementation((path) => Promise.resolve({
      data: { data: path.includes('analytics') ? { weeklyTrend: [], labHealth: [] } : { items: [], total: 0 } },
    }))
  })
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('signs in and shows navigation permitted for the returned role', async () => {
    const user = userEvent.setup()
    api.get.mockImplementation((path) => Promise.resolve({
      data: { data: path.includes('analytics')
        ? { weeklyTrend: [], labHealth: [{ labId: 'lab-1', name: 'Computer Lab', available: 4, total: 5 }] }
        : { items: [], total: 0 } },
    }))
    api.post.mockResolvedValue({
      data: { data: { token: 'test-token', user: { id: 'student-1', name: 'Jordan Lee', email: 'jordan@example.edu', role: 'STUDENT' } } },
    })
    renderApp()

    const nav = screen.getByRole('navigation', { name: 'Public navigation' })
    expect(within(nav).getByRole('link', { name: 'About' })).toHaveAttribute('href', '/about')
    expect(within(nav).getByRole('link', { name: 'Contact Us' })).toHaveAttribute('href', '/contact')
    await user.click(within(nav).getByRole('link', { name: 'Login' }))

    await user.type(screen.getByLabelText('Campus email'), 'jordan@example.edu')
    await user.type(screen.getByLabelText('Password'), 'a-secure-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('heading', { name: /Good (morning|afternoon|evening), Jordan\./ })).toBeInTheDocument()
    expect(await screen.findByText('My open reports')).toBeInTheDocument()
    expect(screen.getByText('My latest reports')).toBeInTheDocument()
    expect(screen.getByText('4 of 5 available')).toBeInTheDocument()
    expect(screen.queryByText('No lab inventory yet')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Fault tickets' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Verification' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'People & access' })).not.toBeInTheDocument()
    expect(localStorage.getItem('labpulse-token')).toBe('test-token')
  })

  it('shows the server error when credentials are rejected', async () => {
    const user = userEvent.setup()
    api.post.mockRejectedValue({ response: { data: { message: 'Email or password is incorrect.' } } })
    renderApp(['/login'])

    await user.type(screen.getByLabelText('Campus email'), 'invalid@example.edu')
    await user.type(screen.getByLabelText('Password'), 'incorrect-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect.')
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/auth/login', {
      email: 'invalid@example.edu',
      password: 'incorrect-password',
      portal: 'user',
    }))
  })
})

describe('LabPulse account management', () => {
  beforeEach(() => {
    values.clear()
    vi.stubGlobal('localStorage', storage)
    api.get.mockReset()
    api.post.mockReset()
    api.patch.mockReset()
    api.delete.mockReset()
    values.set('labpulse-token', 'admin-token')
    values.set('labpulse-user', JSON.stringify({
      id: 'admin-1',
      name: 'Campus Administrator',
      email: 'admin@example.edu',
      role: 'ADMIN',
    }))
    api.get.mockImplementation((path) => Promise.resolve({
      data: { data: path === '/api/users' ? { items: [
        { _id: 'admin-1', name: 'Campus Administrator', email: 'admin@example.edu', role: 'ADMIN', active: true, createdAt: '2026-01-01' },
        { _id: 'tech-1', name: 'Avery Morgan', email: 'avery@example.edu', role: 'TECHNICIAN', active: true, createdAt: '2026-01-02' },
      ] } : path.includes('analytics') ? { weeklyTrend: [], labHealth: [] } : { items: [], total: 0 } },
    }))
  })

  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('allows admins to create accounts and does not offer a self-deactivation action', async () => {
    const user = userEvent.setup()
    api.post.mockResolvedValue({ data: { data: { id: 'new-user', name: 'Casey Park', role: 'TECHNICIAN', active: true } } })
    renderApp()

    await user.click(screen.getByRole('link', { name: 'People & access' }))
    expect(await screen.findByRole('heading', { name: 'People & access' })).toBeInTheDocument()
    expect(await screen.findByText('Your account')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add account' }))
    await user.type(screen.getByLabelText('Full name'), 'Casey Park')
    await user.type(screen.getByLabelText('Campus email'), 'casey@example.edu')
    await user.selectOptions(screen.getByLabelText('Role'), 'TECHNICIAN')
    await user.type(screen.getByLabelText('Temporary password'), 'SecureCampus9!')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/users', {
      name: 'Casey Park',
      email: 'casey@example.edu',
      role: 'TECHNICIAN',
      password: 'SecureCampus9!',
    }))
  })

  it('lets admins set a temporary password for another account', async () => {
    const user = userEvent.setup()
    api.patch.mockResolvedValue({ data: { data: { id: 'tech-1', name: 'Avery Morgan', role: 'TECHNICIAN' } } })
    renderApp(['/users'])

    await user.click(await screen.findByRole('button', { name: 'Reset password' }))
    await user.type(screen.getByLabelText('Temporary password'), 'TemporaryCampus9!')
    await user.type(screen.getByLabelText('Confirm temporary password'), 'TemporaryCampus9!')
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reset password' }))

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/users/tech-1/password', {
      password: 'TemporaryCampus9!',
    }))
  })

  it('lets admins edit another account identity and role', async () => {
    const user = userEvent.setup()
    api.patch.mockResolvedValue({
      data: { data: { _id: 'tech-1', name: 'Avery Morgan', email: 'avery.updated@example.edu', role: 'LAB_ASSISTANT', active: true } },
    })
    renderApp(['/users'])

    await user.click(await screen.findByRole('button', { name: 'Edit' }))
    await user.clear(screen.getByLabelText('Campus email'))
    await user.type(screen.getByLabelText('Campus email'), 'avery.updated@example.edu')
    await user.selectOptions(screen.getByLabelText('Role'), 'LAB_ASSISTANT')
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Save account' }))

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/users/tech-1', {
      name: 'Avery Morgan',
      email: 'avery.updated@example.edu',
      role: 'LAB_ASSISTANT',
    }))
  })
})

describe('LabPulse inventory management', () => {
  const lab = { _id: 'lab-1', name: 'Computer Lab', code: 'CL-01', building: 'Technology Hall', active: true }
  const equipment = {
    _id: 'asset-1',
    name: 'Workstation 1',
    assetTag: 'CL-01-PC-01',
    type: 'Desktop computer',
    status: 'FAULTY',
    lab,
    notes: 'Display fault reported',
  }

  beforeEach(() => {
    values.clear()
    vi.stubGlobal('localStorage', storage)
    api.get.mockReset()
    api.post.mockReset()
    api.patch.mockReset()
    api.delete.mockReset()
    values.set('labpulse-token', 'admin-token')
    values.set('labpulse-user', JSON.stringify({
      id: 'admin-1',
      name: 'Campus Administrator',
      email: 'admin@example.edu',
      role: 'ADMIN',
    }))
    api.get.mockImplementation((path) => Promise.resolve({
      data: { data: path === '/api/labs/manage'
        ? { items: [lab] }
        : path === '/api/equipment'
          ? { items: [equipment] }
          : { weeklyTrend: [], labHealth: [], items: [] } },
    }))
  })

  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('creates a laboratory from the administrator inventory page', async () => {
    const user = userEvent.setup()
    api.post.mockResolvedValue({ data: { data: { _id: 'lab-2', name: 'Design Studio', code: 'DS-01', active: true } } })
    renderApp()

    await user.click(screen.getByRole('link', { name: 'Labs & inventory' }))
    expect(await screen.findByRole('heading', { name: 'Labs & inventory' })).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Add lab' })[0])
    await user.type(screen.getByLabelText('Laboratory name'), 'Design Studio')
    await user.type(screen.getByLabelText('Lab code'), 'DS-01')
    await user.click(screen.getByRole('button', { name: 'Add laboratory' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/labs', {
      name: 'Design Studio',
      code: 'DS-01',
    }))
  })

  it('edits asset details without sending a workflow-managed status', async () => {
    const user = userEvent.setup()
    api.patch.mockResolvedValue({ data: { data: { ...equipment, name: 'Workstation 1A' } } })
    renderApp()

    await user.click(screen.getByRole('link', { name: 'Labs & inventory' }))
    expect(await screen.findByText('CL-01-PC-01')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: /Edit/ })[1])
    await user.clear(screen.getByLabelText('Equipment name'))
    await user.type(screen.getByLabelText('Equipment name'), 'Workstation 1A')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/equipment/asset-1', {
      name: 'Workstation 1A',
      assetTag: 'CL-01-PC-01',
      type: 'Desktop computer',
      notes: 'Display fault reported',
    }))
    expect(api.patch.mock.calls[0][1]).not.toHaveProperty('status')
  })
})

describe('LabPulse fault category management', () => {
  beforeEach(() => {
    values.clear()
    vi.stubGlobal('localStorage', storage)
    api.get.mockReset()
    api.post.mockReset()
    api.patch.mockReset()
    api.delete.mockReset()
    values.set('labpulse-token', 'admin-token')
    values.set('labpulse-user', JSON.stringify({
      id: 'admin-1',
      name: 'Campus Administrator',
      email: 'admin@example.edu',
      role: 'ADMIN',
    }))
    api.get.mockImplementation((path) => Promise.resolve({
      data: { data: path === '/api/fault-categories/manage'
        ? { items: [{ _id: 'category-1', name: 'Display', active: true, createdAt: '2026-01-01' }] }
        : { items: [], total: 0 } },
    }))
  })

  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('lets admins add a fault category', async () => {
    const user = userEvent.setup()
    api.post.mockResolvedValue({ data: { data: { _id: 'category-2', name: 'Battery', active: true } } })
    renderApp()

    await user.click(screen.getByRole('link', { name: 'Fault categories' }))
    expect(await screen.findByRole('heading', { name: 'Fault categories' })).toBeInTheDocument()
    expect(await screen.findByText('Display')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Add category' }))
    await user.type(screen.getByLabelText('Category name'), 'Battery')
    await user.click(screen.getAllByRole('button', { name: 'Add category' })[1])

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/fault-categories', { name: 'Battery' }))
  })
})

describe('LabPulse ticket CSV export', () => {
  beforeEach(() => {
    values.clear()
    vi.stubGlobal('localStorage', storage)
    api.get.mockReset()
    api.post.mockReset()
    api.patch.mockReset()
    api.delete.mockReset()
    values.set('labpulse-token', 'admin-token')
    values.set('labpulse-user', JSON.stringify({
      id: 'admin-1',
      name: 'Campus Administrator',
      email: 'admin@example.edu',
      role: 'ADMIN',
    }))
    api.get.mockImplementation((path) => Promise.resolve({
      data: { data: { items: path === '/api/issues' ? [{
        _id: 'issue-1', ticketId: 'LP-20261211-ABC123', status: 'REPORTED',
        equipment: { name: 'Workstation 1', assetTag: 'CL-01-PC-01' },
        lab: { name: 'Computer Lab' }, category: { name: 'Display' },
      }] : [], total: 1 } },
    }))
  })

  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('downloads the admin CSV for the selected ticket status', async () => {
    const user = userEvent.setup()
    const createObjectURL = vi.fn(() => 'blob:labpulse-export')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    api.get.mockImplementation((path) => Promise.resolve(path === '/api/issues/export.csv'
      ? { data: new Blob(['Ticket ID\r\nLP-20261211-ABC123']) }
      : { data: { data: { items: [{ _id: 'issue-1', ticketId: 'LP-20261211-ABC123', status: 'REPORTED' }], total: 1 } } }))
    renderApp(['/issues'])

    await user.click(await screen.findByRole('button', { name: 'Export CSV' }))

    await waitFor(() => expect(api.get).toHaveBeenCalledWith('/api/issues/export.csv', {
      params: { status: undefined },
      responseType: 'blob',
    }))
    expect(createObjectURL).toHaveBeenCalled()
    expect(click).toHaveBeenCalled()
    expect(await screen.findByRole('status')).toHaveTextContent('Ticket CSV downloaded.')
  })
})

describe('LabPulse ticket details', () => {
  const ticketId = '507f1f77bcf86cd799439011'
  const issue = {
    ticketId: 'LP-20261210-ABC123',
    status: 'REPAIR_COMPLETED_PENDING_VERIFICATION',
    createdAt: '2026-12-10T09:00:00.000Z',
    description: 'The workstation display flickers after startup.',
    reporter: { name: 'Jordan Lee' },
    lab: { name: 'Computer Lab 1', code: 'CL-01' },
    equipment: { name: 'Computer 3', assetTag: 'DEMO-CL-01-PC-03', status: 'PENDING_VERIFICATION' },
    category: { name: 'Display' },
    assignedTechnician: { name: 'Avery Morgan' },
    diagnosis: 'The display cable was loose.',
    repairAction: 'Reseated the cable and checked the display.',
    history: [
      { _id: 'history-1', to: 'REPORTED', note: 'Fault reported.', actor: { name: 'Jordan Lee', role: 'STUDENT' }, createdAt: '2026-12-10T09:00:00.000Z' },
      { _id: 'history-2', from: 'REPORTED', to: 'ACKNOWLEDGED', note: 'Technician claimed the ticket.', actor: { name: 'Avery Morgan', role: 'TECHNICIAN' }, createdAt: '2026-12-10T10:00:00.000Z' },
      { _id: 'history-3', from: 'UNDER_REPAIR', to: 'REPAIR_COMPLETED_PENDING_VERIFICATION', note: 'Repair submitted for an independent check.', actor: { name: 'Avery Morgan', role: 'TECHNICIAN' }, createdAt: '2026-12-10T11:00:00.000Z' },
    ],
  }

  beforeEach(() => {
    values.clear()
    vi.stubGlobal('localStorage', storage)
    api.get.mockReset()
    api.post.mockReset()
    api.patch.mockReset()
    api.delete.mockReset()
    values.set('labpulse-token', 'student-token')
    values.set('labpulse-user', JSON.stringify({
      id: 'student-1',
      name: 'Jordan Lee',
      email: 'jordan@example.edu',
      role: 'STUDENT',
    }))
    api.get.mockResolvedValue({ data: { data: issue } })
  })

  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it('shows the authorized ticket notes and chronological workflow history', async () => {
    renderApp([`/issues/${ticketId}`])

    expect(await screen.findByRole('heading', { name: issue.ticketId })).toBeInTheDocument()
    expect(screen.getByText('The workstation display flickers after startup.')).toBeInTheDocument()
    expect(screen.getByText('The display cable was loose.')).toBeInTheDocument()
    expect(screen.getByText('Repair submitted for verification')).toBeInTheDocument()
    expect(screen.getAllByText('Avery Morgan · Technician')).toHaveLength(2)
    const timelineEntries = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(timelineEntries[0]).toHaveTextContent('Fault reported')
    expect(timelineEntries[1]).toHaveTextContent('Ticket claimed')
    expect(timelineEntries[2]).toHaveTextContent('Repair submitted for verification')
    expect(screen.getByRole('link', { name: 'Back to tickets' })).toHaveAttribute('href', '/issues')
    expect(api.get).toHaveBeenCalledWith(`/api/issues/${ticketId}`)
  })
})

describe('LabPulse audit log', () => {
  beforeEach(() => {
    values.clear()
    vi.stubGlobal('localStorage', storage)
    api.get.mockReset()
    api.post.mockReset()
    api.patch.mockReset()
    api.delete.mockReset()
    values.set('labpulse-token', 'admin-token')
    values.set('labpulse-user', JSON.stringify({
      id: 'admin-1',
      name: 'Campus Administrator',
      email: 'admin@example.edu',
      role: 'ADMIN',
    }))
    api.get.mockImplementation((path) => Promise.resolve({
      data: { data: path === '/api/audit-logs'
        ? { items: [{
          _id: 'audit-1',
          action: 'REPAIR_VERIFIED',
          entityId: '507f1f77bcf86cd799439011',
          ticketId: 'LP-20261210-ABC123',
          createdAt: '2026-12-10T11:00:00.000Z',
          actor: { name: 'Morgan Lee', role: 'LAB_ASSISTANT' },
        }], total: 1, page: 1, limit: 25 }
        : path.includes('analytics') ? { weeklyTrend: [], labHealth: [] } : { items: [], total: 0 } },
    }))
  })

  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('lets admins review a ticket audit event and open its ticket history', async () => {
    const user = userEvent.setup()
    renderApp()

    await user.click(screen.getByRole('link', { name: 'Audit log' }))

    expect(await screen.findByRole('heading', { name: 'Audit log' })).toBeInTheDocument()
    expect(await within(screen.getByRole('table')).findByText('Repair verified')).toBeInTheDocument()
    expect(screen.getByText('Morgan Lee')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'LP-20261210-ABC123' })).toHaveAttribute('href', '/issues/507f1f77bcf86cd799439011')
    expect(api.get).toHaveBeenCalledWith('/api/audit-logs', {
      params: { page: 1, limit: 25, action: undefined },
    })
  })
})

describe('LabPulse verification history', () => {
  const issueObjectId = '507f1f77bcf86cd799439011'

  beforeEach(() => {
    values.clear()
    vi.stubGlobal('localStorage', storage)
    api.get.mockReset()
    api.post.mockReset()
    api.patch.mockReset()
    api.delete.mockReset()
    values.set('labpulse-token', 'assistant-token')
    values.set('labpulse-user', JSON.stringify({
      id: 'assistant-1',
      name: 'Taylor Kim',
      email: 'taylor@example.edu',
      role: 'LAB_ASSISTANT',
    }))
    api.get.mockImplementation((path) => Promise.resolve({
      data: { data: path === '/api/verification-history'
        ? { items: [{
          _id: 'verification-1',
          approved: false,
          reason: 'The screen still flickers after restart.',
          verifiedAt: '2026-12-10T12:00:00.000Z',
          verifier: { name: 'Taylor Kim', role: 'LAB_ASSISTANT' },
          issue: {
            _id: issueObjectId,
            ticketId: 'LP-20261210-ABC123',
            equipment: { name: 'Computer 3' },
            lab: { name: 'Computer Lab 1' },
          },
        }], total: 1, page: 1, limit: 10 }
        : { items: [], total: 0 } },
    }))
  })

  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('shows returned repairs, verifier feedback, and a link to the ticket history', async () => {
    renderApp(['/verification'])

    expect(await screen.findByText('Repair returned')).toBeInTheDocument()
    expect(screen.getByText('The screen still flickers after restart.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'LP-20261210-ABC123' })).toHaveAttribute('href', `/issues/${issueObjectId}`)
    expect(api.get).toHaveBeenCalledWith('/api/verification-history', {
      params: { page: 1, limit: 10, outcome: undefined },
    })
  })
})

describe('LabPulse technician repair history', () => {
  const issueObjectId = '507f1f77bcf86cd799439011'

  beforeEach(() => {
    values.clear()
    vi.stubGlobal('localStorage', storage)
    api.get.mockReset()
    api.post.mockReset()
    api.patch.mockReset()
    api.delete.mockReset()
    values.set('labpulse-token', 'technician-token')
    values.set('labpulse-user', JSON.stringify({
      id: 'technician-1',
      name: 'Avery Morgan',
      email: 'avery@example.edu',
      role: 'TECHNICIAN',
    }))
    api.get.mockResolvedValue({
      data: { data: { items: [{
        _id: issueObjectId,
        ticketId: 'LP-20261210-ABC123',
        status: 'VERIFIED',
        updatedAt: '2026-12-10T12:00:00.000Z',
        diagnosis: 'A loose display cable caused flickering.',
        repairAction: 'Reseated the cable and checked the display.',
        equipment: { name: 'Computer 3', assetTag: 'CL-01-PC-03' },
        lab: { name: 'Computer Lab 1' },
        category: { name: 'Display' },
      }], total: 1, page: 1, limit: 25 } },
    })
  })

  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('shows assigned work, recorded repair notes, and ticket history links', async () => {
    renderApp(['/my-work'])

    expect(await screen.findByRole('heading', { name: 'My repair history' })).toBeInTheDocument()
    expect(screen.getByText('A loose display cable caused flickering.')).toBeInTheDocument()
    expect(screen.getByText('Reseated the cable and checked the display.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'LP-20261210-ABC123' })).toHaveAttribute('href', `/issues/${issueObjectId}`)
    expect(api.get).toHaveBeenCalledWith('/api/issues/my-work', {
      params: { page: 1, limit: 25, status: undefined },
    })
  })
})

describe('LabPulse profile settings', () => {
  const currentProfile = {
    id: 'admin-1',
    name: 'Campus Administrator',
    email: 'admin@example.edu',
    role: 'ADMIN',
    active: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  }

  beforeEach(() => {
    values.clear()
    vi.stubGlobal('localStorage', storage)
    api.get.mockReset()
    api.post.mockReset()
    api.patch.mockReset()
    api.delete.mockReset()
    values.set('labpulse-token', 'admin-token')
    values.set('labpulse-user', JSON.stringify(currentProfile))
    api.get.mockResolvedValue({ data: { data: currentProfile } })
  })

  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('updates the display name and persists the returned profile', async () => {
    const user = userEvent.setup()
    const updatedProfile = { ...currentProfile, name: 'Campus Operations Admin' }
    api.patch.mockResolvedValue({ data: { data: updatedProfile } })
    renderApp(['/profile'])

    const nameInput = await screen.findByLabelText('Display name')
    await user.clear(nameInput)
    await user.type(nameInput, updatedProfile.name)
    await user.click(screen.getByRole('button', { name: 'Save profile' }))

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/auth/profile', { name: updatedProfile.name }))
    expect(JSON.parse(localStorage.getItem('labpulse-user'))).toMatchObject(updatedProfile)
    expect(await screen.findByRole('status')).toHaveTextContent('Your profile was updated.')
  })

  it('submits a current and confirmed new password', async () => {
    const user = userEvent.setup()
    api.patch.mockResolvedValue({ data: { data: { passwordChanged: true } } })
    renderApp(['/profile'])

    await user.type(await screen.findByLabelText('Current password'), 'OldPassword123!')
    await user.type(screen.getByLabelText('New password'), 'NewPassword456!')
    await user.type(screen.getByLabelText('Confirm new password'), 'NewPassword456!')
    await user.click(screen.getByRole('button', { name: 'Change password' }))

    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/auth/password', {
      currentPassword: 'OldPassword123!',
      newPassword: 'NewPassword456!',
      confirmPassword: 'NewPassword456!',
    }))
  })
})

describe('LabPulse fault reporting page and priority workflow', () => {
  beforeEach(() => {
    values.clear()
    vi.stubGlobal('localStorage', storage)
    api.get.mockReset()
    api.post.mockReset()
    api.patch.mockReset()
    api.delete.mockReset()
    values.set('labpulse-token', 'student-token')
    values.set('labpulse-user', JSON.stringify({
      id: 'student-1',
      name: 'Jordan Lee',
      email: 'jordan@example.edu',
      role: 'STUDENT',
    }))
    api.get.mockImplementation((path) => {
      if (path === '/api/labs') {
        return Promise.resolve({ data: { data: { items: [{ _id: 'lab-1', name: 'Computer Lab 1', code: 'CL-01' }] } } })
      }
      if (path === '/api/equipment') {
        return Promise.resolve({
          data: { data: { items: [{ _id: 'eq-1', name: 'Workstation 4', assetTag: 'CL-01-PC-04', lab: { _id: 'lab-1', name: 'Computer Lab 1' }, status: 'AVAILABLE' }] } },
        })
      }
      if (path === '/api/fault-categories') {
        return Promise.resolve({ data: { data: { items: [{ _id: 'cat-1', name: 'Display' }] } } })
      }
      return Promise.resolve({ data: { data: { items: [], total: 0 } } })
    })
  })

  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('submits a fault report with priority and renders the server receipt', async () => {
    const user = userEvent.setup()
    api.post.mockResolvedValue({
      data: {
        data: {
          id: 'issue-99',
          ticketId: 'LP-20261211-XYZ999',
          status: 'REPORTED',
          priority: 'HIGH',
          createdAt: '2026-12-11T10:00:00.000Z',
        },
      },
    })
    renderApp(['/report'])

    expect(await screen.findByRole('heading', { name: 'Report equipment fault' })).toBeInTheDocument()
    await user.selectOptions(await screen.findByLabelText('Laboratory'), 'lab-1')
    await user.selectOptions(screen.getByLabelText('Equipment'), 'eq-1')
    await user.selectOptions(screen.getByLabelText('Fault category'), 'cat-1')
    await user.selectOptions(screen.getByLabelText('Priority'), 'HIGH')
    await user.type(screen.getByLabelText('What’s happening?'), 'The workstation monitor has no HDMI signal.')
    await user.click(screen.getByRole('button', { name: 'Submit report' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/issues', {
      labId: 'lab-1',
      equipmentId: 'eq-1',
      categoryId: 'cat-1',
      priority: 'HIGH',
      description: 'The workstation monitor has no HDMI signal.',
    }))
    const matches = await screen.findAllByText(/LP-20261211-XYZ999/)
    expect(matches.length).toBeGreaterThanOrEqual(1)
    expect(screen.getByRole('link', { name: /Open ticket timeline/ })).toHaveAttribute('href', '/issues/issue-99')
  })
})

describe('LabPulse analytics downtime and repeat faults', () => {
  beforeEach(() => {
    values.clear()
    vi.stubGlobal('localStorage', storage)
    api.get.mockReset()
    values.set('labpulse-token', 'admin-token')
    values.set('labpulse-user', JSON.stringify({
      id: 'admin-1',
      name: 'Campus Administrator',
      email: 'admin@example.edu',
      role: 'ADMIN',
    }))
    api.get.mockImplementation((path) => {
      if (path === '/api/analytics/summary') {
        return Promise.resolve({
          data: {
            data: {
              totalFaults: 12,
              openFaults: 2,
              underRepair: 1,
              pendingVerification: 1,
              avgResolutionHours: 4.5,
              totalDowntimeHours: 18.5,
              weeklyTrend: [{ day: 'Mon', reported: 2, resolved: 1 }],
              categoryDistribution: [{ name: 'Display', count: 5, percentage: 42 }],
              priorityDistribution: [{ priority: 'HIGH', count: 3 }],
              repeatFaults: [{
                equipmentId: 'eq-1',
                equipmentName: 'Workstation 3',
                assetTag: 'CL-01-PC-03',
                labName: 'Computer Lab 1',
                categoryName: 'Display',
                count: 3,
                lastReportedAt: '2026-12-10T10:00:00.000Z',
              }],
              topDowntimeEquipment: [{
                equipmentId: 'eq-1',
                equipmentName: 'Workstation 3',
                assetTag: 'CL-01-PC-03',
                labName: 'Computer Lab 1',
                incidents: 3,
                downtimeHours: 11.2,
              }],
            },
          },
        })
      }
      return Promise.resolve({ data: { data: { items: [], total: 0 } } })
    })
  })

  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('displays computed downtime, repeat faults, and priority analytics', async () => {
    renderApp(['/analytics'])

    expect(await screen.findByRole('heading', { name: 'Insights & reports' })).toBeInTheDocument()
    expect(await screen.findByText('4.5h')).toBeInTheDocument()
    expect(screen.getByText('18.5h')).toBeInTheDocument()
    expect(screen.getAllByText('Workstation 3').length).toBeGreaterThanOrEqual(2)
    expect(screen.getByText('11.2h')).toBeInTheDocument()
  })
})

describe('LabPulse settings page', () => {
  beforeEach(() => {
    values.clear()
    vi.stubGlobal('localStorage', storage)
    values.set('labpulse-token', 'student-token')
    values.set('labpulse-user', JSON.stringify({
      id: 'student-1',
      name: 'Jordan Lee',
      email: 'jordan@example.edu',
      role: 'STUDENT',
    }))
  })

  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('saves workspace display preferences locally', async () => {
    const user = userEvent.setup()
    renderApp(['/settings'])

    expect(await screen.findByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Default tickets per page'), '50')
    await user.click(screen.getByRole('button', { name: 'Save preferences' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Workspace settings saved.')
    expect(JSON.parse(localStorage.getItem('labpulse-prefs'))).toMatchObject({ pageSize: 50, liveToasts: true })
  }, 15000)
})

describe('LabPulse public pages, registration, admin login, and site management', () => {
  beforeEach(() => {
    values.clear()
    vi.stubGlobal('localStorage', storage)
    api.get.mockReset()
    api.post.mockReset()
    api.patch.mockReset()
    api.delete.mockReset()
    api.get.mockImplementation((path) => {
      if (path === '/api/site') {
        return Promise.resolve({
          data: {
            data: {
              content: {
                brandTagline: 'Smart Campus Lab Fault & Repair Tracking',
                heroTitle: 'Every lab fault tracked from report to verified fix.',
                heroSubtitle: 'Server-stamped tickets and independent verification.',
                aboutHeading: 'Built for accountable campus laboratories',
                aboutBody: 'Transparent campus lab operations.',
                contactEmail: 'support@labpulse.local',
                contactPhone: '+91 80 4000 2026',
                contactAddress: 'Block B, Engineering Campus',
                supportHours: 'Mon – Sat, 8:30 AM – 5:30 PM',
              },
              stats: { activeLabs: 3, totalEquipment: 40, availableEquipment: 36 },
            },
          },
        })
      }
      if (path === '/api/contact') return Promise.resolve({ data: { data: { items: [] } } })
      if (path.includes('analytics')) return Promise.resolve({ data: { data: { weeklyTrend: [], labHealth: [] } } })
      return Promise.resolve({ data: { data: { items: [], total: 0 } } })
    })
  })

  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('submits a contact inquiry from the Contact Us page', async () => {
    const user = userEvent.setup()
    api.post.mockResolvedValue({ data: { data: { id: 'msg-1', status: 'NEW' } } })
    renderApp(['/contact'])

    expect(await screen.findByRole('heading', { name: 'Get in touch with campus lab support' })).toBeInTheDocument()
    await user.type(screen.getByLabelText('Your name'), 'Sam Rivera')
    await user.type(screen.getByLabelText('Email address'), 'sam@campus.edu')
    await user.type(screen.getByLabelText('Subject'), 'Lab access question')
    await user.type(screen.getByLabelText('Message'), 'Can we add a new electronics lab workstation?')
    await user.click(screen.getByRole('button', { name: 'Send message' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/contact', {
      name: 'Sam Rivera',
      email: 'sam@campus.edu',
      subject: 'Lab access question',
      message: 'Can we add a new electronics lab workstation?',
    }))
    expect(await screen.findByRole('status')).toHaveTextContent('Your message has been sent to the campus administrator.')
  })

  it('registers a new user account through the Register tab without auto-logging in', async () => {
    const user = userEvent.setup()
    api.post.mockResolvedValue({
      data: { data: { registered: true, user: { id: 'stu-2', name: 'Maya Lin', email: 'maya@campus.edu', role: 'STUDENT' } } },
    })
    renderApp(['/register'])

    await user.type(screen.getByLabelText('Full name'), 'Maya Lin')
    await user.type(screen.getByLabelText('Campus email'), 'maya@campus.edu')
    await user.type(screen.getByLabelText('Password'), 'CampusPass123!')
    await user.type(screen.getByLabelText('Confirm password'), 'CampusPass123!')
    await user.click(screen.getByRole('button', { name: 'Create user account' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/auth/register', {
      name: 'Maya Lin',
      email: 'maya@campus.edu',
      password: 'CampusPass123!',
      confirmPassword: 'CampusPass123!',
    }))
    expect(localStorage.getItem('labpulse-token')).toBeNull()
    expect(await screen.findByRole('heading', { name: 'User Sign In' })).toBeInTheDocument()
    expect(await screen.findByRole('status')).toHaveTextContent('Registration successful! Please sign in with your new account.')
    expect(screen.getByLabelText('Campus email')).toHaveValue('maya@campus.edu')
  })

  it('signs in through the separate Admin Login portal and lets admin update site content', async () => {
    const user = userEvent.setup()
    api.post.mockResolvedValue({
      data: { data: { token: 'admin-token', user: { id: 'admin-1', name: 'Campus Admin', email: 'admin@campus.edu', role: 'ADMIN' } } },
    })
    api.patch.mockResolvedValue({ data: { data: {} } })
    renderApp(['/admin-login'])

    expect(await screen.findByRole('heading', { name: 'Administrator Sign In' })).toBeInTheDocument()
    await user.type(screen.getByLabelText('Campus email'), 'admin@campus.edu')
    await user.type(screen.getByLabelText('Password'), 'AdminPass1234!')
    await user.click(screen.getByRole('button', { name: 'Sign in as Admin' }))

    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/auth/login', {
      email: 'admin@campus.edu',
      password: 'AdminPass1234!',
      portal: 'admin',
    }))
    await user.click(await screen.findByRole('link', { name: 'Website & inquiries' }))
    expect(await screen.findByRole('heading', { name: 'Website & inquiries' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Save website changes' }))
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('/api/site', expect.objectContaining({
      contactEmail: 'support@labpulse.local',
    })))
  }, 15000)
})
