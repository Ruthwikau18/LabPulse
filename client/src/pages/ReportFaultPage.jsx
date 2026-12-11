import { useEffect, useState } from 'react'
import { ArrowRight, CheckCircle2, ImagePlus, ShieldCheck, Wrench, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import api, { getErrorMessage } from '../services/api'
import { formatDateTime } from '../utils/formatters'

const MAX_IMAGE_BYTES = 3 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

export function FaultReportForm({ initialLabId = '', initialEquipmentId = '', onSubmitted, onCancel }) {
  const [labs, setLabs] = useState([])
  const [equipment, setEquipment] = useState([])
  const [categories, setCategories] = useState([])
  const [form, setForm] = useState({
    labId: initialLabId,
    equipmentId: initialEquipmentId,
    categoryId: '',
    priority: 'MEDIUM',
    description: '',
  })
  const [imageFile, setImageFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    Promise.all([
      api.get('/api/labs'),
      api.get('/api/equipment', { params: { status: 'AVAILABLE', limit: 200 } }),
      api.get('/api/fault-categories'),
    ])
      .then(([labResponse, equipmentResponse, categoryResponse]) => {
        setLabs(labResponse.data.data.items)
        setEquipment(equipmentResponse.data.data.items)
        setCategories(categoryResponse.data.data.items)
      })
      .catch((requestError) => setError(getErrorMessage(requestError)))
  }, [])

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const availableEquipment = equipment.filter(
    (item) => !form.labId || item.lab?._id === form.labId || item.lab === form.labId,
  )

  function handleFileChange(event) {
    const file = event.target.files?.[0]
    if (!file) return
    if (!ALLOWED_TYPES.includes(file.type)) {
      setError('Please select a JPG, PNG, or WebP image.')
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError('Image size must be 3 MB or smaller.')
      return
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setError('')
    setImageFile(file)
    setPreviewUrl(URL.createObjectURL(file))
  }

  function clearImage() {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setImageFile(null)
    setPreviewUrl('')
  }

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      let response
      if (imageFile) {
        const body = new FormData()
        body.append('labId', form.labId)
        body.append('equipmentId', form.equipmentId)
        body.append('categoryId', form.categoryId)
        body.append('priority', form.priority)
        body.append('description', form.description)
        body.append('image', imageFile)
        response = await api.post('/api/issues', body, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      } else {
        response = await api.post('/api/issues', form)
      }
      clearImage()
      setForm({ labId: '', equipmentId: '', categoryId: '', priority: 'MEDIUM', description: '' })
      onSubmitted(response.data.data)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="report-form" onSubmit={submit}>
      <label>
        Laboratory
        <select
          value={form.labId}
          onChange={(event) => setForm({ ...form, labId: event.target.value, equipmentId: '' })}
          required
        >
          <option value="">Select a lab</option>
          {labs.map((lab) => (
            <option value={lab._id} key={lab._id}>
              {lab.name} ({lab.code})
            </option>
          ))}
        </select>
      </label>

      <label>
        Equipment
        <select
          value={form.equipmentId}
          onChange={(event) => setForm({ ...form, equipmentId: event.target.value })}
          required
        >
          <option value="">Select available equipment</option>
          {availableEquipment.map((item) => (
            <option value={item._id} key={item._id}>
              {item.name} · {item.assetTag}
            </option>
          ))}
        </select>
      </label>

      <label>
        Fault category
        <select
          value={form.categoryId}
          onChange={(event) => setForm({ ...form, categoryId: event.target.value })}
          required
        >
          <option value="">Choose a category</option>
          {categories.map((category) => (
            <option value={category._id} key={category._id}>
              {category.name}
            </option>
          ))}
        </select>
      </label>

      <label>
        Priority
        <select
          value={form.priority}
          onChange={(event) => setForm({ ...form, priority: event.target.value })}
          required
        >
          <option value="LOW">Low · Minor inconvenience</option>
          <option value="MEDIUM">Medium · Standard lab fault</option>
          <option value="HIGH">High · Blocks workstation use</option>
          <option value="CRITICAL">Critical · Safety or lab-wide impact</option>
        </select>
      </label>

      <label>
        What’s happening?
        <textarea
          rows="4"
          maxLength={1200}
          minLength={8}
          placeholder="Describe what you noticed and when it started…"
          value={form.description}
          onChange={(event) => setForm({ ...form, description: event.target.value })}
          required
        />
      </label>

      <div className="file-upload-box">
        <label htmlFor="fault-image-input" style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#586670', fontSize: 10, fontWeight: 600 }}>
          <ImagePlus size={14} /> Attach photo <small className="field-optional">Optional · JPG, PNG, WebP (max 3 MB)</small>
        </label>
        <input
          id="fault-image-input"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
        />
        {imageFile && previewUrl && (
          <div className="file-upload-preview">
            <img src={previewUrl} alt="Selected fault preview" />
            <div className="file-upload-meta">
              <b>{imageFile.name}</b>
              <small>{Math.round(imageFile.size / 1024)} KB</small>
            </div>
            <button type="button" className="button button-secondary button-small" onClick={clearImage}>
              <X size={13} /> Remove
            </button>
          </div>
        )}
      </div>

      <div className="report-note">
        <ShieldCheck size={15} /> Submitting marks the equipment FAULTY and stamps a unique ticket ID on the server.
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions">
        {onCancel && (
          <button type="button" className="button button-secondary" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
        )}
        <button className="button button-primary" disabled={busy}>
          {busy ? 'Submitting…' : 'Submit report'} <ArrowRight size={16} />
        </button>
      </div>
    </form>
  )
}

export default function ReportFaultPage({ notify }) {
  const [searchParams] = useSearchParams()
  const [receipt, setReceipt] = useState(null)

  const initialLabId = searchParams.get('labId') || ''
  const initialEquipmentId = searchParams.get('equipmentId') || ''

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />FAULT REPORTING</div>
          <h1>Report equipment fault</h1>
          <p>Submit a verified issue ticket with server-stamped receipt and optional photo evidence.</p>
        </div>
        <Link className="button button-secondary" to="/issues">View my tickets</Link>
      </div>

      {receipt && (
        <div className="report-success-banner" role="status">
          <div>
            <CheckCircle2 size={18} />
            <span>
              Ticket <b>{receipt.ticketId}</b> created at {formatDateTime(receipt.createdAt)} · Priority: <b>{receipt.priority}</b>
            </span>
          </div>
          <Link className="button button-primary button-small" to={`/issues/${receipt.id}`}>
            Open ticket timeline <ArrowRight size={14} />
          </Link>
        </div>
      )}

      <div className="report-page-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Fault details</h2>
              <p>Only currently AVAILABLE equipment can be reported to prevent duplicate open tickets.</p>
            </div>
            <Wrench size={17} style={{ color: '#7b918c' }} />
          </div>
          <FaultReportForm
            initialLabId={initialLabId}
            initialEquipmentId={initialEquipmentId}
            onSubmitted={(created) => {
              setReceipt(created)
              notify(`Ticket ${created.ticketId} submitted.`)
              window.dispatchEvent(new Event('labpulse:refresh'))
            }}
          />
        </section>

        <aside className="panel report-guide-panel">
          <h2>How LabPulse handles your report</h2>
          <p style={{ color: '#86929b', fontSize: 10, margin: 0 }}>
            No more verbal reporting or wondering whether someone logged the issue.
          </p>
          <ol className="report-guide-list">
            <li><b>Atomic status lock:</b> Equipment transitions from <code>AVAILABLE</code> to <code>FAULTY</code> immediately.</li>
            <li><b>Server timestamp:</b> Your ticket ID and report time are generated by the backend clock.</li>
            <li><b>Single technician claim:</b> Only one technician can claim and diagnose your ticket.</li>
            <li><b>Independent check:</b> Equipment stays out of service until a lab assistant verifies the fix.</li>
          </ol>
        </aside>
      </div>
    </div>
  )
}
