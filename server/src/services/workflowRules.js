import { AppError } from '../utils/http.js'

export const issueStatuses = [
  'REPORTED',
  'ACKNOWLEDGED',
  'UNDER_REPAIR',
  'REPAIR_COMPLETED_PENDING_VERIFICATION',
  'VERIFIED',
]

export const issuePriorities = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']

export function assertVerificationAllowed(issue, verifierId) {
  if (issue.status !== 'REPAIR_COMPLETED_PENDING_VERIFICATION') {
    throw new AppError(409, 'This ticket is not waiting for verification.')
  }
  if (String(issue.assignedTechnician) === String(verifierId)) {
    throw new AppError(403, 'The technician who performed the repair cannot verify it.')
  }
}

export function getVerificationTransition(approved) {
  return approved
    ? { issueStatus: 'VERIFIED', equipmentStatus: 'AVAILABLE' }
    : { issueStatus: 'UNDER_REPAIR', equipmentStatus: 'UNDER_REPAIR' }
}

/**
 * Determines whether an authenticated user is authorized to view a specific issue
 * or download its uploaded attachment.
 */
export function canViewIssue(issue, user) {
  if (!issue || !user) return false
  if (user.role === 'ADMIN') return true
  const reporterId = issue.reporter?._id ?? issue.reporter
  const technicianId = issue.assignedTechnician?._id ?? issue.assignedTechnician
  if (user.role === 'STUDENT') {
    return String(reporterId) === String(user._id)
  }
  if (user.role === 'TECHNICIAN') {
    return String(technicianId) === String(user._id) || (!technicianId && issue.status === 'REPORTED')
  }
  if (user.role === 'LAB_ASSISTANT') {
    return issue.status === 'REPAIR_COMPLETED_PENDING_VERIFICATION' || issue.status === 'VERIFIED'
  }
  return false
}
