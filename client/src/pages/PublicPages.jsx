import { useEffect, useState } from 'react'
import {
  Activity, ArrowRight, Building2, CheckCircle2, Clock3, Cpu, Lock,
  Mail, MapPin, Phone, ShieldCheck, UserCheck, UserPlus, Wrench,
} from 'lucide-react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import api, { getErrorMessage } from '../services/api'

const defaultSite = {
  brandTagline: 'Smart Campus Lab Fault & Repair Tracking',
  heroTitle: 'Every lab fault tracked from report to verified fix.',
  heroSubtitle: 'LabPulse replaces informal lab reporting with server-stamped tickets, atomic technician claims, and mandatory independent verification.',
  aboutHeading: 'Built for accountable campus laboratories',
  aboutBody: 'Students report faulty workstations in seconds, technicians claim and document repairs without duplicate effort, and lab assistants independently verify equipment before it returns to service.',
  contactEmail: 'support@labpulse.local',
  contactPhone: '+91 80 4000 2026',
  contactAddress: 'Block B, Engineering Campus',
  supportHours: 'Mon – Sat, 8:30 AM – 5:30 PM',
}

function useSiteInfo() {
  const [content, setContent] = useState(defaultSite)
  const [stats, setStats] = useState({ activeLabs: 0, totalEquipment: 0, availableEquipment: 0 })

  useEffect(() => {
    let mounted = true
    api.get('/api/site')
      .then(({ data }) => {
        if (!mounted) return
        if (data?.data?.content) setContent({ ...defaultSite, ...data.data.content })
        if (data?.data?.stats) setStats(data.data.stats)
      })
      .catch(() => {
        // Fallback to default public copy when offline or in isolated tests
      })
    return () => { mounted = false }
  }, [])

  return { content, stats }
}

function PublicLayout({ user, children }) {
  return (
    <div className="public-shell">
      <header className="public-nav-wrap">
        <div className="public-nav">
          <Link className="brand" to="/">
            <span className="brand-mark"><Activity size={18} /></span>
            labpulse<span className="brand-dot">.</span>
          </Link>
          <nav className="public-links" aria-label="Public navigation">
            <NavLink to="/" end className={({ isActive }) => `public-link ${isActive ? 'public-link-active' : ''}`}>Home</NavLink>
            <NavLink to="/about" className={({ isActive }) => `public-link ${isActive ? 'public-link-active' : ''}`}>About</NavLink>
            <NavLink to="/contact" className={({ isActive }) => `public-link ${isActive ? 'public-link-active' : ''}`}>Contact Us</NavLink>
            {user ? (
              <Link className="button button-primary button-small" to="/">
                Dashboard <ArrowRight size={14} />
              </Link>
            ) : (
              <Link className="button button-primary button-small" to="/login">
                Login <ArrowRight size={14} />
              </Link>
            )}
          </nav>
        </div>
      </header>
      <main className="public-main">{children}</main>
      <footer className="public-footer">
        <div className="public-footer-inner">
          <span>© 2026 LabPulse · Smart Campus Lab Operations</span>
          <div className="public-footer-links">
            <Link to="/about">About</Link>
            <Link to="/contact">Contact Us</Link>
            <Link to="/login">User Login</Link>
            <Link to="/admin-login">Admin Login</Link>
          </div>
        </div>
      </footer>
    </div>
  )
}

export function HomePage({ user }) {
  const { content, stats } = useSiteInfo()

  return (
    <PublicLayout user={user}>
      <section className="public-hero">
        <div className="public-hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> {content.brandTagline.toUpperCase()}</div>
          <h1>{content.heroTitle}</h1>
          <p>{content.heroSubtitle}</p>
          <div className="public-hero-actions">
            <Link className="button button-primary" to="/login">
              User Login & Register <ArrowRight size={16} />
            </Link>
            <Link className="button button-secondary" to="/admin-login">
              <ShieldCheck size={16} /> Admin Login
            </Link>
          </div>
        </div>
        <aside className="public-hero-card" aria-label="Live campus status">
          <div className="public-card-head">
            <span className="status-badge status-green"><i /> System Ready</span>
            <small>Server-verified state</small>
          </div>
          <div className="public-stat-grid">
            <div><b>{stats.activeLabs}</b><small>Active labs</small></div>
            <div><b>{stats.totalEquipment}</b><small>Tracked assets</small></div>
            <div><b>{stats.availableEquipment}</b><small>Available now</small></div>
          </div>
          <div className="public-workflow-mini">
            <div><CheckCircle2 size={15} /><span><b>Strict role isolation:</b> users view & report; only admins modify website & inventory.</span></div>
            <div><Wrench size={15} /><span><b>Atomic claims:</b> two technicians cannot claim the same ticket.</span></div>
            <div><ShieldCheck size={15} /><span><b>Independent check:</b> repairs require separate verification before return to service.</span></div>
          </div>
        </aside>
      </section>

      <section className="public-section">
        <div className="public-section-head">
          <div className="eyebrow"><span className="eyebrow-line" /> CORE WORKFLOW</div>
          <h2>From fault report to verified availability</h2>
        </div>
        <div className="public-steps-grid">
          <article className="panel public-step-card">
            <span className="public-step-num">01</span>
            <h3>User reports fault</h3>
            <p>Select lab, available equipment, category, priority, and optional photo. Equipment locks to FAULTY immediately.</p>
          </article>
          <article className="panel public-step-card">
            <span className="public-step-num">02</span>
            <h3>Technician claims</h3>
            <p>Atomic database locking ensures one technician owns the repair and records diagnosis & action notes.</p>
          </article>
          <article className="panel public-step-card">
            <span className="public-step-num">03</span>
            <h3>Independent verification</h3>
            <p>A lab assistant or administrator verifies the fix (or returns it with a reason) before status returns to AVAILABLE.</p>
          </article>
          <article className="panel public-step-card">
            <span className="public-step-num">04</span>
            <h3>Admin governance</h3>
            <p>Only administrators can add, edit, or delete labs, equipment, categories, accounts, and website content.</p>
          </article>
        </div>
      </section>

      <section className="public-section public-split-band">
        <div className="panel public-band-card">
          <div className="eyebrow"><span className="eyebrow-line" /> ABOUT LABPULSE</div>
          <h2>{content.aboutHeading}</h2>
          <p>{content.aboutBody}</p>
          <Link className="text-button" to="/about">Read more about LabPulse <ArrowRight size={14} /></Link>
        </div>
        <div className="panel public-band-card">
          <div className="eyebrow"><span className="eyebrow-line" /> CONTACT & SUPPORT</div>
          <h2>Reach campus lab operations</h2>
          <p>Questions about lab access, equipment onboarding, or account permissions? Send a message directly to the admin desk.</p>
          <div className="public-contact-quick">
            <span><Mail size={14} /> {content.contactEmail}</span>
            <span><Clock3 size={14} /> {content.supportHours}</span>
          </div>
          <Link className="text-button" to="/contact">Open Contact Us <ArrowRight size={14} /></Link>
        </div>
      </section>
    </PublicLayout>
  )
}

export function AboutPage({ user }) {
  const { content } = useSiteInfo()

  return (
    <PublicLayout user={user}>
      <section className="public-page-header">
        <div className="eyebrow"><span className="eyebrow-line" /> ABOUT US</div>
        <h1>{content.aboutHeading}</h1>
        <p>{content.aboutBody}</p>
      </section>

      <section className="public-steps-grid" style={{ marginTop: 18 }}>
        <article className="panel public-step-card">
          <Building2 size={20} style={{ color: '#0d907e', marginBottom: 8 }} />
          <h3>Centralized Lab Records</h3>
          <p>Every computer, projector, and lab instrument has a unique asset tag, location, and live workflow status.</p>
        </article>
        <article className="panel public-step-card">
          <UserCheck size={20} style={{ color: '#0d907e', marginBottom: 8 }} />
          <h3>User & Admin Separation</h3>
          <p>Students and visitors can browse equipment availability, submit fault reports, and track their own tickets — without changing website records.</p>
        </article>
        <article className="panel public-step-card">
          <Lock size={20} style={{ color: '#0d907e', marginBottom: 8 }} />
          <h3>Auditability & Integrity</h3>
          <p>Every state transition and administrative change is timestamped, server-validated, and logged in MongoDB.</p>
        </article>
        <article className="panel public-step-card">
          <Cpu size={20} style={{ color: '#0d907e', marginBottom: 8 }} />
          <h3>Real-Time Operations</h3>
          <p>Socket.IO broadcasts role-scoped ticket state changes alongside downtime and repeat-fault analytics.</p>
        </article>
      </section>
    </PublicLayout>
  )
}

export function ContactPage({ user }) {
  const { content } = useSiteInfo()
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setSent(false)
    try {
      await api.post('/api/contact', form)
      setSent(true)
      setForm({ name: '', email: '', subject: '', message: '' })
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <PublicLayout user={user}>
      <section className="public-page-header">
        <div className="eyebrow"><span className="eyebrow-line" /> CONTACT US</div>
        <h1>Get in touch with campus lab support</h1>
        <p>Submit an inquiry to our administrators or reach out using the lab desk details below.</p>
      </section>

      <div className="public-contact-grid">
        <section className="panel">
          <div className="panel-heading"><div><h2>Send a message</h2><p>Messages are delivered to the administrator inbox.</p></div></div>
          <form className="report-form" onSubmit={submit}>
            <label htmlFor="contact-name">Your name<input id="contact-name" maxLength={100} minLength={2} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label>
            <label htmlFor="contact-email">Email address<input id="contact-email" type="email" maxLength={254} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required /></label>
            <label htmlFor="contact-subject">Subject<input id="contact-subject" maxLength={140} minLength={3} value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} required /></label>
            <label htmlFor="contact-message">Message<textarea id="contact-message" rows="4" maxLength={2000} minLength={10} value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} required /></label>
            {error && <div className="form-error" role="alert">{error}</div>}
            {sent && <div className="import-summary" role="status">Your message has been sent to the campus administrator.</div>}
            <div className="modal-actions">
              <button className="button button-primary" disabled={busy}>{busy ? 'Sending…' : 'Send message'} <ArrowRight size={15} /></button>
            </div>
          </form>
        </section>

        <aside className="panel report-guide-panel">
          <h2>Support desk details</h2>
          <p style={{ color: '#86929b', fontSize: 10, margin: 0 }}>Managed directly by the campus administrator.</p>
          <dl className="contact-details-list">
            <div><dt><Mail size={14} /> Email</dt><dd>{content.contactEmail}</dd></div>
            <div><dt><Phone size={14} /> Phone</dt><dd>{content.contactPhone}</dd></div>
            <div><dt><MapPin size={14} /> Location</dt><dd>{content.contactAddress}</dd></div>
            <div><dt><Clock3 size={14} /> Hours</dt><dd>{content.supportHours}</dd></div>
          </dl>
        </aside>
      </div>
    </PublicLayout>
  )
}

export function AuthPortalPage({ initialMode = 'user', onLogin }) {
  const navigate = useNavigate()
  const mode = initialMode
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [regForm, setRegForm] = useState({ name: '', email: '', password: '', confirmPassword: '' })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  function switchMode(nextMode) {
    setError('')
    setNotice('')
    if (nextMode === 'admin') navigate('/admin-login')
    else if (nextMode === 'register') navigate('/register')
    else navigate('/login')
  }

  async function submitLogin(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const portal = mode === 'admin' ? 'admin' : 'user'
      const { data } = await api.post('/api/auth/login', { email, password, portal })
      localStorage.setItem('labpulse-token', data.data.token)
      localStorage.setItem('labpulse-user', JSON.stringify(data.data.user))
      onLogin(data.data.user)
      navigate('/')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  async function submitRegister(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (regForm.password !== regForm.confirmPassword) {
      setError('Password and confirmation must match.')
      return
    }
    setBusy(true)
    try {
      await api.post('/api/auth/register', regForm)
      setEmail(regForm.email)
      setPassword('')
      setRegForm({ name: '', email: '', password: '', confirmPassword: '' })
      setNotice('Registration successful! Please sign in with your new account.')
      navigate('/login')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  const isAdmin = mode === 'admin'
  const isRegister = mode === 'register'

  return (
    <PublicLayout user={null}>
      <main className="login-page login-page-embedded">
        <section className={`login-story ${isAdmin ? 'login-story-admin' : ''}`}>
          <div className="brand brand-light">
            <span className="brand-mark"><Activity size={19} /></span>
            labpulse<span className="brand-dot">.</span>
          </div>
          <div className="story-copy">
            <div className="eyebrow eyebrow-light">
              <span className="eyebrow-line" /> {isAdmin ? 'ADMINISTRATOR CONTROL' : isRegister ? 'NEW CAMPUS ACCOUNT' : 'CAMPUS USER ACCESS'}
            </div>
            <h1>
              {isAdmin ? <>Manage labs,<br /><em>users & site.</em></> : isRegister ? <>Create your<br /><em>user account.</em></> : <>Every repair<br />has a <em>clear next step.</em></>}
            </h1>
            <p>
              {isAdmin
                ? 'Authorized administrators add, update, and delete labs, equipment, users, tickets, and public website details.'
                : isRegister
                  ? 'Register as a campus user to check equipment availability, submit fault reports, and track your tickets.'
                  : 'Sign in as a student, technician, or lab assistant to view equipment and follow repairs.'}
            </p>
          </div>
          <div className="story-bottom">
            <div className="story-metric">
              <span className="story-metric-icon"><ShieldCheck size={17} /></span>
              <span><b>Role-enforced access</b><small>{isAdmin ? 'Administrator credentials required' : 'User workspace is read-only for site settings'}</small></span>
            </div>
          </div>
          <div className="story-orbit orbit-one" /><div className="story-orbit orbit-two" />
        </section>

        <section className="login-panel">
          <div className="auth-portal-tabs" role="tablist" aria-label="Authentication portal">
            <button type="button" role="tab" aria-selected={mode === 'user'} className={mode === 'user' ? 'auth-tab auth-tab-active' : 'auth-tab'} onClick={() => switchMode('user')}>
              User Login
            </button>
            <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'auth-tab auth-tab-active' : 'auth-tab'} onClick={() => switchMode('register')}>
              Register
            </button>
            <button type="button" role="tab" aria-selected={mode === 'admin'} className={mode === 'admin' ? 'auth-tab auth-tab-active' : 'auth-tab'} onClick={() => switchMode('admin')}>
              Admin Login
            </button>
          </div>

          <div className="login-heading" style={{ marginTop: 26 }}>
            <h2>{isAdmin ? 'Administrator Sign In' : isRegister ? 'Create User Account' : 'User Sign In'}</h2>
            <p>
              {isAdmin
                ? 'Sign in with an administrator account to manage the website and records.'
                : isRegister
                  ? 'Register a new campus user account. Only admins can grant elevated roles.'
                  : 'Use your student, technician, or lab assistant credentials.'}
            </p>
          </div>

          {isRegister ? (
            <form className="login-form" onSubmit={submitRegister}>
              <label htmlFor="reg-name">Full name</label>
              <input id="reg-name" autoComplete="name" placeholder="Jordan Lee" value={regForm.name} onChange={(event) => setRegForm({ ...regForm, name: event.target.value })} required minLength={2} maxLength={100} />

              <label htmlFor="reg-email">Campus email</label>
              <input id="reg-email" type="email" autoComplete="email" placeholder="you@campus.edu" value={regForm.email} onChange={(event) => setRegForm({ ...regForm, email: event.target.value })} required />

              <label htmlFor="reg-password">Password</label>
              <input id="reg-password" type="password" autoComplete="new-password" placeholder="At least 8 characters" value={regForm.password} onChange={(event) => setRegForm({ ...regForm, password: event.target.value })} required minLength={8} maxLength={128} />

              <label htmlFor="reg-confirm">Confirm password</label>
              <input id="reg-confirm" type="password" autoComplete="new-password" placeholder="Repeat your password" value={regForm.confirmPassword} onChange={(event) => setRegForm({ ...regForm, confirmPassword: event.target.value })} required minLength={8} maxLength={128} />

              {error && <div className="form-error" role="alert">{error}</div>}
              <button className="button button-primary login-submit" disabled={busy}>
                <UserPlus size={16} /> {busy ? 'Creating account…' : 'Create user account'} <ArrowRight size={17} />
              </button>
            </form>
          ) : (
            <form className="login-form" onSubmit={submitLogin}>
              <label htmlFor="email">Campus email</label>
              <div className="input-wrap">
                <span className="input-prefix">@</span>
                <input id="email" type="email" autoComplete="username" placeholder={isAdmin ? 'admin@campus.edu' : 'you@campus.edu'} value={email} onChange={(event) => setEmail(event.target.value)} required />
              </div>
              <div className="password-label">
                <label htmlFor="password">Password</label>
                <button type="button" className="text-button" onClick={() => setError('Please contact your campus administrator to reset your password.')}>Forgot password?</button>
              </div>
              <input className="password-input" id="password" type="password" autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={8} />
              {notice && <div className="import-summary" role="status">{notice}</div>}
              {error && <div className="form-error" role="alert">{error}</div>}
              <button className="button button-primary login-submit" disabled={busy}>
                {busy ? 'Signing in…' : isAdmin ? 'Sign in as Admin' : 'Sign in'} <ArrowRight size={17} />
              </button>
            </form>
          )}
        </section>
      </main>
    </PublicLayout>
  )
}
