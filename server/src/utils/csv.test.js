import test from 'node:test'
import assert from 'node:assert/strict'
import { csvCell, parseCsv } from './csv.js'

test('CSV cells escape quotes, commas, and line breaks', () => {
  assert.equal(csvCell('Desk, "A"\nsecond line'), '"Desk, ""A""\nsecond line"')
})

test('CSV cells neutralize spreadsheet formulas after leading whitespace', () => {
  assert.equal(csvCell('  =HYPERLINK("https://example.test")'), '"\'  =HYPERLINK(""https://example.test"")"')
})

test('CSV cells represent missing values as empty cells', () => {
  assert.equal(csvCell(null), '""')
})

test('parseCsv parses BOM-prefixed, quoted, and CRLF CSV rows cleanly', () => {
  const rows = parseCsv('\uFEFFname,assetTag,labCode,notes\r\n"Workstation, 1",CL-01-PC-01,CL-01,"Line ""A"""\r\n\r\nPrinter 1,CL-02-PR-01,CL-02,Ready\r\n')
  assert.equal(rows.length, 3)
  assert.deepEqual(rows[0], ['name', 'assetTag', 'labCode', 'notes'])
  assert.deepEqual(rows[1], ['Workstation, 1', 'CL-01-PC-01', 'CL-01', 'Line "A"'])
  assert.deepEqual(rows[2], ['Printer 1', 'CL-02-PR-01', 'CL-02', 'Ready'])
})
