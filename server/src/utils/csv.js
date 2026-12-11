export function csvCell(value) {
  const text = value == null ? '' : String(value)
  const safeText = /^[\s]*[=+\-@]/u.test(text) ? `'${text}` : text
  return `"${safeText.replaceAll('"', '""')}"`
}
