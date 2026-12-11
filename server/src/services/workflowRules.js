import { AppError } from '../utils/http.js'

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
