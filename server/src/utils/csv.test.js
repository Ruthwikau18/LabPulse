import test from 'node:test'
import assert from 'node:assert/strict'
import { csvCell } from './csv.js'

test('CSV cells escape quotes, commas, and line breaks', () => {
  assert.equal(csvCell('Desk, "A"\nsecond line'), '"Desk, ""A""\nsecond line"')
})

test('CSV cells neutralize spreadsheet formulas after leading whitespace', () => {
  assert.equal(csvCell('  =HYPERLINK("https://example.test")'), '"\'  =HYPERLINK(""https://example.test"")"')
})

test('CSV cells represent missing values as empty cells', () => {
  assert.equal(csvCell(null), '""')
})
