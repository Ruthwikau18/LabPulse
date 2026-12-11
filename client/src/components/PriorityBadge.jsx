export default function PriorityBadge({ priority = 'MEDIUM' }) {
  const value = String(priority || 'MEDIUM').toUpperCase()
  const labels = {
    LOW: 'Low',
    MEDIUM: 'Medium',
    HIGH: 'High',
    CRITICAL: 'Critical',
  }
  const tone = value === 'CRITICAL'
    ? 'priority-critical'
    : value === 'HIGH'
      ? 'priority-high'
      : value === 'LOW'
        ? 'priority-low'
        : 'priority-medium'
  return <span className={`priority-badge ${tone}`}>{labels[value] || 'Medium'}</span>
}
