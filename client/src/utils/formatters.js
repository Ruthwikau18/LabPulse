export function prettyRole(role = '') {
  return role.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function firstName(name = '') {
  return name.trim().split(/\s+/)[0] || 'there'
}

export function getGreeting() {
  const hour = new Date().getHours()
  return hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
}

export function formatDate(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(date)
}

export function formatDateTime(value) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

export function shortStatus(status = '') {
  return status.replaceAll('_', ' ').toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())
}

export function auditActionLabel(action = '') {
  const labels = {
    ISSUE_REPORTED: 'Fault reported',
    ISSUE_CLAIMED: 'Ticket claimed',
    REPAIR_STARTED: 'Repair started',
    REPAIR_SUBMITTED: 'Repair submitted',
    REPAIR_VERIFIED: 'Repair verified',
    REPAIR_RETURNED: 'Repair returned',
    ISSUE_DELETED: 'Ticket deleted',
    EQUIPMENT_IMPORTED: 'Equipment CSV imported',
    EQUIPMENT_CREATED: 'Equipment added',
    EQUIPMENT_DELETED: 'Equipment deleted',
    LAB_CREATED: 'Laboratory added',
    LAB_DELETED: 'Laboratory deleted',
    USER_REGISTERED: 'User registered',
    USER_DELETED: 'User deleted',
    SITE_CONTENT_UPDATED: 'Website content updated',
  }
  return labels[action] || shortStatus(action)
}

export function timelineTitle(entry) {
  if (entry.to === 'REPORTED') return 'Fault reported'
  if (entry.to === 'ACKNOWLEDGED') return 'Ticket claimed'
  if (entry.to === 'UNDER_REPAIR') return entry.from === 'REPAIR_COMPLETED_PENDING_VERIFICATION' ? 'Repair returned for more work' : 'Repair started'
  if (entry.to === 'REPAIR_COMPLETED_PENDING_VERIFICATION') return 'Repair submitted for verification'
  if (entry.to === 'VERIFIED') return 'Repair verified'
  return shortStatus(entry.to || 'Update')
}

export function timelineTone(status) {
  if (status === 'VERIFIED') return 'timeline-complete'
  if (status === 'REPAIR_COMPLETED_PENDING_VERIFICATION') return 'timeline-review'
  if (status === 'UNDER_REPAIR' || status === 'ACKNOWLEDGED') return 'timeline-progress'
  return 'timeline-reported'
}

const PREFS_KEY = 'labpulse-prefs'

export function getWorkspacePrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return {
      pageSize: [10, 20, 50].includes(Number(parsed.pageSize)) ? Number(parsed.pageSize) : 20,
      liveToasts: parsed.liveToasts !== false,
    }
  } catch {
    return { pageSize: 20, liveToasts: true }
  }
}

export function saveWorkspacePrefs(prefs) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    // Ignore storage quota errors
  }
}
