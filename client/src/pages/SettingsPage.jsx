import { useState } from 'react'
import { ArrowRight, Bell, Settings2, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getWorkspacePrefs, saveWorkspacePrefs } from '../utils/formatters'

export default function SettingsPage({ user, notify }) {
  const [prefs, setPrefs] = useState(() => getWorkspacePrefs())

  function save(event) {
    event.preventDefault()
    saveWorkspacePrefs(prefs)
    notify('Workspace settings saved.')
  }

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />PREFERENCES</div>
          <h1>Settings</h1>
          <p>Customize your workspace defaults and review account security options.</p>
        </div>
      </div>

      <div className="settings-grid">
        <section className="panel settings-panel">
          <div className="panel-heading" style={{ padding: '0 0 12px' }}>
            <div><h2>Workspace display</h2><p>Saved in your browser for this workstation</p></div>
            <Settings2 size={17} style={{ color: '#789089' }} />
          </div>
          <form className="report-form" style={{ padding: 0 }} onSubmit={save}>
            <label>
              Default tickets per page
              <select
                value={prefs.pageSize}
                onChange={(event) => setPrefs({ ...prefs, pageSize: Number(event.target.value) })}
              >
                <option value={10}>10 tickets per page</option>
                <option value={20}>20 tickets per page</option>
                <option value={50}>50 tickets per page</option>
              </select>
            </label>
            <label className="catalog-checkbox">
              <input
                type="checkbox"
                checked={prefs.liveToasts}
                onChange={(event) => setPrefs({ ...prefs, liveToasts: event.target.checked })}
              />
              <span>
                <b>Show live Socket.IO update alerts</b>
                <small>Display a notification in the bell menu whenever a permitted ticket changes state.</small>
              </span>
            </label>
            <div className="modal-actions" style={{ justifyContent: 'flex-start' }}>
              <button className="button button-primary">Save preferences</button>
            </div>
          </form>
        </section>

        <section className="panel settings-panel">
          <div className="panel-heading" style={{ padding: '0 0 12px' }}>
            <div><h2>Account & password security</h2><p>Signed in as {user.email}</p></div>
            <ShieldCheck size={17} style={{ color: '#789089' }} />
          </div>
          <p>
            Your campus role ({user.role}) and email are managed by an administrator. You can update your display name or rotate your password on your profile page.
          </p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <Link className="button button-secondary" to="/profile">
              Open my profile & password <ArrowRight size={15} />
            </Link>
          </div>
          <div className="report-note" style={{ marginTop: 14 }}>
            <Bell size={15} /> Real-time updates are scoped strictly to tickets you are authorized to access.
          </div>
        </section>
      </div>
    </div>
  )
}
