import { useState } from 'react'
import { ArrowRight, Download, FileSpreadsheet, X } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'

export default function CsvImportModal({ onClose, onImported }) {
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')
  const [summary, setSummary] = useState(null)

  async function downloadTemplate() {
    setDownloading(true)
    setError('')
    try {
      const { data } = await api.get('/api/equipment/template.csv', { responseType: 'blob' })
      const url = window.URL.createObjectURL(data)
      const link = document.createElement('a')
      link.href = url
      link.download = 'labpulse-equipment-template.csv'
      link.hidden = true
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => window.URL.revokeObjectURL(url), 0)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setDownloading(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (!file) {
      setError('Choose a .csv file to import.')
      return
    }
    setBusy(true)
    setError('')
    setSummary(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const { data } = await api.post('/api/equipment/import', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setSummary(data.data)
      if (data.data.imported > 0) {
        await onImported(data.data)
      }
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose() }}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="csv-import-title">
        <div className="modal-heading">
          <div>
            <span className="modal-icon"><FileSpreadsheet size={18} /></span>
            <div>
              <h2 id="csv-import-title">Import equipment CSV</h2>
              <p>Bulk-register assets using lab codes (max 500 rows).</p>
            </div>
          </div>
          <button className="icon-button" aria-label="Close dialog" disabled={busy} onClick={onClose}>
            <X size={19} />
          </button>
        </div>
        <form className="report-form" onSubmit={submit}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <small className="field-hint">Required columns: <code>name, assetTag, labCode</code></small>
            <button type="button" className="button button-secondary button-small" disabled={downloading} onClick={downloadTemplate}>
              <Download size={13} /> {downloading ? 'Downloading…' : 'Template CSV'}
            </button>
          </div>
          <div className="file-upload-box">
            <label htmlFor="equipment-csv-file" style={{ color: '#586670', fontSize: 10, fontWeight: 600 }}>
              Equipment CSV file
            </label>
            <input
              id="equipment-csv-file"
              type="file"
              accept=".csv,text/csv"
              onChange={(event) => setFile(event.target.files?.[0] || null)}
            />
          </div>
          {summary && (
            <div className="import-summary" role="status">
              <b>Import finished:</b> {summary.imported} imported, {summary.skipped} skipped (already registered).
              {summary.errors?.length > 0 && (
                <ul className="import-errors">
                  {summary.errors.map((item) => <li key={item}>{item}</li>)}
                </ul>
              )}
            </div>
          )}
          {error && <div className="form-error" role="alert">{error}</div>}
          <div className="modal-actions">
            <button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>
              Close
            </button>
            <button className="button button-primary" disabled={busy || !file}>
              {busy ? 'Importing…' : 'Import equipment'} <ArrowRight size={16} />
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
