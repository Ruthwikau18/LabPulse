import { useCallback, useEffect, useState } from 'react'
import { CheckCircle2, Globe, Mail, Trash2 } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import { formatDateTime } from '../utils/formatters'

export default function ManageSitePage({ notify }) {
  const [content, setContent] = useState({
    brandTagline: '',
    heroTitle: '',
    heroSubtitle: '',
    aboutHeading: '',
    aboutBody: '',
    contactEmail: '',
    contactPhone: '',
    contactAddress: '',
    supportHours: '',
  })
  const [inquiries, setInquiries] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [siteRes, contactRes] = await Promise.all([
        api.get('/api/site'),
        api.get('/api/contact'),
      ])
      if (siteRes.data?.data?.content) {
        const c = siteRes.data.data.content
        setContent({
          brandTagline: c.brandTagline || '',
          heroTitle: c.heroTitle || '',
          heroSubtitle: c.heroSubtitle || '',
          aboutHeading: c.aboutHeading || '',
          aboutBody: c.aboutBody || '',
          contactEmail: c.contactEmail || '',
          contactPhone: c.contactPhone || '',
          contactAddress: c.contactAddress || '',
          supportHours: c.supportHours || '',
        })
      }
      setInquiries(contactRes.data?.data?.items || [])
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    Promise.resolve().then(reload)
  }, [reload])

  async function saveContent(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await api.patch('/api/site', content)
      notify('Website Home, About, and Contact details updated.')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  async function toggleInquiry(item) {
    const nextStatus = item.status === 'NEW' ? 'RESOLVED' : 'NEW'
    try {
      const { data } = await api.patch(`/api/contact/${item._id}`, { status: nextStatus })
      setInquiries((current) => current.map((entry) => entry._id === item._id ? data.data : entry))
      notify(`Inquiry marked ${nextStatus.toLowerCase()}.`)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    }
  }

  async function deleteInquiry(item) {
    if (!window.confirm(`Delete inquiry "${item.subject}" from ${item.name}?`)) return
    try {
      await api.delete(`/api/contact/${item._id}`)
      setInquiries((current) => current.filter((entry) => entry._id !== item._id))
      notify('Contact inquiry deleted.')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    }
  }

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />WEBSITE ADMINISTRATION</div>
          <h1>Website & inquiries</h1>
          <p>Only administrators can edit public Home, About, and Contact Us content or manage submitted inquiries.</p>
        </div>
      </div>

      {error && (
        <div className="connection-notice">
          <span><Globe size={16} /></span>
          <div><b>Could not load or update website data.</b><p>{error}</p></div>
          <button className="text-button" onClick={reload}>Try again</button>
        </div>
      )}

      <div className="report-page-grid">
        <section className="panel">
          <div className="panel-heading">
            <div><h2>Public Home, About & Contact content</h2><p>Updates reflect immediately on the public landing pages</p></div>
            <Globe size={17} style={{ color: '#789089' }} />
          </div>
          <form className="report-form" onSubmit={saveContent}>
            <label>Brand tagline<input maxLength={140} minLength={4} value={content.brandTagline} onChange={(e) => setContent({ ...content, brandTagline: e.target.value })} required /></label>
            <label>Home hero title<input maxLength={180} minLength={6} value={content.heroTitle} onChange={(e) => setContent({ ...content, heroTitle: e.target.value })} required /></label>
            <label>Home hero subtitle<textarea rows="2" maxLength={500} minLength={10} value={content.heroSubtitle} onChange={(e) => setContent({ ...content, heroSubtitle: e.target.value })} required /></label>
            <label>About heading<input maxLength={160} minLength={4} value={content.aboutHeading} onChange={(e) => setContent({ ...content, aboutHeading: e.target.value })} required /></label>
            <label>About description<textarea rows="3" maxLength={2000} minLength={15} value={content.aboutBody} onChange={(e) => setContent({ ...content, aboutBody: e.target.value })} required /></label>
            <label>Contact email<input type="email" maxLength={160} value={content.contactEmail} onChange={(e) => setContent({ ...content, contactEmail: e.target.value })} required /></label>
            <label>Contact phone<input maxLength={60} value={content.contactPhone} onChange={(e) => setContent({ ...content, contactPhone: e.target.value })} required /></label>
            <label>Campus address<input maxLength={240} value={content.contactAddress} onChange={(e) => setContent({ ...content, contactAddress: e.target.value })} required /></label>
            <label>Support hours<input maxLength={120} value={content.supportHours} onChange={(e) => setContent({ ...content, supportHours: e.target.value })} required /></label>
            <div className="modal-actions">
              <button className="button button-primary" disabled={saving || loading}>
                {saving ? 'Saving…' : 'Save website changes'}
              </button>
            </div>
          </form>
        </section>

        <section className="panel">
          <div className="panel-heading">
            <div><h2>Contact Us inbox</h2><p>{inquiries.length} submitted {inquiries.length === 1 ? 'inquiry' : 'inquiries'}</p></div>
            <Mail size={17} style={{ color: '#789089' }} />
          </div>
          {loading ? (
            <div className="table-loading"><span /><span /><span /></div>
          ) : inquiries.length ? (
            <div className="verification-history-list">
              {inquiries.map((item) => (
                <article className="verification-history-row" key={item._id} style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
                  <div className="verification-history-main">
                    <div className="verification-history-top">
                      <div>
                        <b>{item.subject}</b>
                        <span className={`status-badge ${item.status === 'RESOLVED' ? 'status-green' : 'status-amber'}`}>
                          <i /> {item.status === 'RESOLVED' ? 'Resolved' : 'New'}
                        </span>
                      </div>
                      <time dateTime={item.createdAt}>{formatDateTime(item.createdAt)}</time>
                    </div>
                    <p>{item.name} · {item.email}</p>
                    <blockquote>{item.message}</blockquote>
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                      <button type="button" className="button button-secondary button-small" onClick={() => toggleInquiry(item)}>
                        <CheckCircle2 size={13} /> {item.status === 'NEW' ? 'Mark resolved' : 'Reopen'}
                      </button>
                      <button type="button" className="button button-secondary button-small reject-button" onClick={() => deleteInquiry(item)}>
                        <Trash2 size={13} /> Delete
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="empty-state empty-compact">
              <span className="empty-icon"><Mail size={18} /></span>
              <h3>No contact inquiries yet</h3>
              <p>Messages submitted from the public Contact Us page appear here.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
