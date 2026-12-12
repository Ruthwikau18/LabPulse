import { useEffect, useState } from 'react'
import {
  Activity, ArrowRight, Building2, CheckCircle2, Clock3, Cpu, Lock,
  Mail, MapPin, Menu, Phone, ShieldCheck, Sparkles, UserCheck, UserPlus, Wrench, X,
} from 'lucide-react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import labCampusImg from '../assets/lab-campus.jpg'
import labEquipmentImg from '../assets/lab-equipment.jpg'
import labHeroImg from '../assets/lab-hero.jpg'
import labTechnicianImg from '../assets/lab-technician.jpg'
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
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="public-shell">
      <header className="public-nav-wrap">
        <div className="public-nav">
          <Link className="brand" to="/" onClick={() => setMenuOpen(false)}>
            <span className="brand-mark"><Activity size={18} /></span>
            labpulse<span className="brand-dot">.</span>
          </Link>
          <button
            type="button"
            className="icon-button public-menu-toggle"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <nav className={`public-links ${menuOpen ? 'public-links-open' : ''}`} aria-label="Public navigation">
            <NavLink to="/" end onClick={() => setMenuOpen(false)} className={({ isActive }) => `public-link ${isActive ? 'public-link-active' : ''}`}>Home</NavLink>
            <NavLink to="/about" onClick={() => setMenuOpen(false)} className={({ isActive }) => `public-link ${isActive ? 'public-link-active' : ''}`}>About</NavLink>
            <NavLink to="/contact" onClick={() => setMenuOpen(false)} className={({ isActive }) => `public-link ${isActive ? 'public-link-active' : ''}`}>Contact Us</NavLink>
            {user ? (
              <Link className="button button-primary" to="/" onClick={() => setMenuOpen(false)}>
                Dashboard <ArrowRight size={15} />
              </Link>
            ) : (
              <Link className="button button-primary" to="/login" onClick={() => setMenuOpen(false)}>
                Login <ArrowRight size={15} />
              </Link>
            )}
          </nav>
        </div>
      </header>
      <main className="public-main">{children}</main>
      <footer className="public-footer">
        <div className="public-footer-inner">
          <div className="public-footer-brand">
            <Link className="brand brand-light" to="/">
              <span className="brand-mark"><Activity size={17} /></span>
              labpulse<span className="brand-dot">.</span>
            </Link>
            <p>Accountable campus laboratory fault reporting, atomic repair workflows, and verified equipment readiness.</p>
          </div>
          <div className="public-footer-cols">
            <div>
              <b>Platform</b>
              <Link to="/">Home</Link>
              <Link to="/about">About</Link>
              <Link to="/contact">Contact Us</Link>
            </div>
            <div>
              <b>Portals</b>
              <Link to="/login">User Login</Link>
              <Link to="/register">Register Account</Link>
              <Link to="/admin-login">Admin Login</Link>
            </div>
          </div>
        </div>
        <div className="public-footer-bottom">
          <span>© 2026 LabPulse · Smart Campus Lab Operations</span>
          <span>Role-verified academic infrastructure platform</span>
        </div>
      </footer>
    </div>
  )
}

export function HomePage({ user }) {
  const { content, stats } = useSiteInfo()
  const readinessPct = stats.totalEquipment
    ? Math.round((stats.availableEquipment / stats.totalEquipment) * 100)
    : 100

  return (
    <PublicLayout user={user}>
      <section className="hero-banner">
        <div className="hero-banner-grid">
          <div className="hero-banner-copy">
            <div className="hero-pill">
              <Sparkles size={13} />
              <span>{content.brandTagline}</span>
            </div>
            <h1>{content.heroTitle}</h1>
            <p className="hero-subtitle">{content.heroSubtitle}</p>
            <div className="public-hero-actions">
              <Link className="button button-primary button-hero" to="/login">
                User Login &amp; Register <ArrowRight size={16} />
              </Link>
              <Link className="button button-hero-ghost" to="/admin-login">
                <ShieldCheck size={16} /> Admin Login
              </Link>
            </div>
            <div className="hero-highlights">
              <div><CheckCircle2 size={15} /><span>Server-stamped tickets</span></div>
              <div><Wrench size={15} /><span>Atomic technician locking</span></div>
              <div><ShieldCheck size={15} /><span>Independent repair verification</span></div>
            </div>
          </div>

          <div className="hero-visual-stack">
            <div className="hero-photo-frame">
              <img
                src={labHeroImg}
                alt="Modern campus computer and electronics engineering laboratory with dual-monitor workstations and oscilloscopes"
              />
              <div className="hero-photo-overlay">
                <span className="status-badge status-green"><i /> System Ready</span>
                <small>Live campus telemetry</small>
              </div>
            </div>

            <aside className="hero-telemetry-card" aria-label="Live campus status">
              <div className="telemetry-stat">
                <b>{stats.activeLabs}</b>
                <small>Active labs</small>
              </div>
              <div className="telemetry-stat">
                <b>{stats.totalEquipment}</b>
                <small>Tracked assets</small>
              </div>
              <div className="telemetry-stat">
                <b>{stats.availableEquipment}</b>
                <small>Available ({readinessPct}%)</small>
              </div>
            </aside>
          </div>
        </div>
      </section>

      <section className="public-section">
        <div className="public-section-head public-section-head-split">
          <div>
            <div className="eyebrow"><span className="eyebrow-line" /> BUILT FOR EVERY CAMPUS ROLE</div>
            <h2>Designed around real laboratory teams</h2>
          </div>
          <p>Strict role separation ensures students report effortlessly, technicians coordinate without collisions, and administrators govern every lab asset.</p>
        </div>

        <div className="showcase-grid">
          <article className="showcase-card">
            <div className="showcase-image-wrap">
              <img src={labCampusImg} alt="Modern university engineering building atrium and campus courtyard" />
              <span className="showcase-tag">Students &amp; Faculty</span>
            </div>
            <div className="showcase-body">
              <h3>Instant fault reporting &amp; status clarity</h3>
              <p>Inspect live lab availability, report hardware issues with photo proof, and follow every ticket transition from your personal dashboard.</p>
            </div>
          </article>

          <article className="showcase-card">
            <div className="showcase-image-wrap">
              <img src={labTechnicianImg} alt="Lab technician inspecting electronics prototype board with digital oscilloscope and diagnostic tablet" />
              <span className="showcase-tag">Technicians</span>
            </div>
            <div className="showcase-body">
              <h3>Atomic claims &amp; diagnostic records</h3>
              <p>Database-enforced locks prevent two technicians from claiming the same ticket while keeping root-cause diagnosis and repair notes searchable.</p>
            </div>
          </article>

          <article className="showcase-card">
            <div className="showcase-image-wrap">
              <img src={labEquipmentImg} alt="Precision engineering lab equipment including digital oscilloscope, DC power supply, and workstation" />
              <span className="showcase-tag">Verification &amp; Admin</span>
            </div>
            <div className="showcase-body">
              <h3>Independent verification &amp; asset governance</h3>
              <p>No repair closes unverified. Lab assistants sign off before assets return to AVAILABLE, backed by downtime analytics and audit trails.</p>
            </div>
          </article>
        </div>
      </section>

      <section className="public-section">
        <div className="public-section-head">
          <div className="eyebrow"><span className="eyebrow-line" /> CORE WORKFLOW</div>
          <h2>From fault report to verified availability</h2>
        </div>
        <div className="public-steps-grid">
          <article className="panel public-step-card">
            <div className="step-card-top">
              <span className="public-step-num">01</span>
              <span className="workflow-pill pill-amber">FAULTY</span>
            </div>
            <h3>User reports fault</h3>
            <p>Select lab, available equipment, category, priority, and optional photo. Equipment transitions to FAULTY immediately.</p>
          </article>
          <article className="panel public-step-card">
            <div className="step-card-top">
              <span className="public-step-num">02</span>
              <span className="workflow-pill pill-blue">UNDER_REPAIR</span>
            </div>
            <h3>Technician claims</h3>
            <p>Atomic locking ensures one technician owns the repair and records diagnosis &amp; action notes cleanly.</p>
          </article>
          <article className="panel public-step-card">
            <div className="step-card-top">
              <span className="public-step-num">03</span>
              <span className="workflow-pill pill-violet">PENDING_CHECK</span>
            </div>
            <h3>Independent verification</h3>
            <p>A lab assistant or administrator verifies the fix (or returns it with a reason) before status returns to AVAILABLE.</p>
          </article>
          <article className="panel public-step-card">
            <div className="step-card-top">
              <span className="public-step-num">04</span>
              <span className="workflow-pill pill-green">AVAILABLE</span>
            </div>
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
          <Link className="button button-secondary" style={{ width: 'fit-content', marginTop: 'auto' }} to="/about">
            Read more about LabPulse <ArrowRight size={15} />
          </Link>
        </div>
        <div className="panel public-band-card public-band-card-accent">
          <div className="eyebrow"><span className="eyebrow-line" /> CONTACT &amp; SUPPORT</div>
          <h2>Reach campus lab operations</h2>
          <p>Questions about lab access, equipment onboarding, or account permissions? Send a message directly to the admin desk.</p>
          <div className="public-contact-quick">
            <span><Mail size={15} /> {content.contactEmail}</span>
            <span><Clock3 size={15} /> {content.supportHours}</span>
            <span><MapPin size={15} /> {content.contactAddress}</span>
          </div>
          <Link className="button button-primary" style={{ width: 'fit-content', marginTop: 'auto' }} to="/contact">
            Open Contact Us <ArrowRight size={15} />
          </Link>
        </div>
      </section>
    </PublicLayout>
  )
}

export function AboutPage({ user }) {
  const { content, stats } = useSiteInfo()

  return (
    <PublicLayout user={user}>
      <section className="about-hero-split">
        <div className="about-hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> ABOUT US</div>
          <h1>{content.aboutHeading}</h1>
          <p>{content.aboutBody}</p>
          <div className="about-metrics-row">
            <div><b>{stats.activeLabs}</b><small>Active Campus Labs</small></div>
            <div><b>{stats.totalEquipment}</b><small>Registered Instruments</small></div>
            <div><b>4 Roles</b><small>Isolated Access Tiers</small></div>
          </div>
          <div className="public-hero-actions" style={{ marginTop: 22 }}>
            <Link className="button button-primary" to="/login">Access Workspace <ArrowRight size={15} /></Link>
            <Link className="button button-secondary" to="/contact">Contact Lab Desk</Link>
          </div>
        </div>
        <div className="about-hero-media">
          <img src={labTechnicianImg} alt="Lab engineer verifying benchtop hardware diagnostics" />
        </div>
      </section>

      <section className="public-steps-grid" style={{ marginTop: 28 }}>
        <article className="panel public-step-card">
          <div className="pillar-icon"><Building2 size={20} /></div>
          <h3>Centralized Lab Records</h3>
          <p>Every computer, oscilloscope, projector, and lab instrument has a unique asset tag, room location, and live workflow status.</p>
        </article>
        <article className="panel public-step-card">
          <div className="pillar-icon"><UserCheck size={20} /></div>
          <h3>User &amp; Admin Separation</h3>
          <p>Students browse equipment availability, submit fault reports, and track their own tickets without altering website records.</p>
        </article>
        <article className="panel public-step-card">
          <div className="pillar-icon"><Lock size={20} /></div>
          <h3>Auditability &amp; Integrity</h3>
          <p>Every state transition, repair note, and administrative change is timestamped, server-validated, and logged in MongoDB.</p>
        </article>
        <article className="panel public-step-card">
          <div className="pillar-icon"><Cpu size={20} /></div>
          <h3>Real-Time Operations</h3>
          <p>Socket.IO broadcasts role-scoped ticket state changes alongside downtime and repeat-fault analytics.</p>
        </article>
      </section>

      <section className="about-equipment-band">
        <div className="about-equipment-media">
          <img src={labEquipmentImg} alt="Calibrated engineering instruments on laboratory workbench" />
        </div>
        <div className="about-equipment-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> LIFECYCLE GUARANTEES</div>
          <h2>Mandatory independent sign-off on every repair</h2>
          <p>A technician cannot verify their own repair. LabPulse enforces an independent check by a Lab Assistant or Administrator before faulty assets return to student use.</p>
          <div className="lifecycle-strip">
            <span className="workflow-pill pill-green">AVAILABLE</span>
            <ArrowRight size={14} />
            <span className="workflow-pill pill-amber">FAULTY</span>
            <ArrowRight size={14} />
            <span className="workflow-pill pill-blue">UNDER_REPAIR</span>
            <ArrowRight size={14} />
            <span className="workflow-pill pill-violet">PENDING_VERIFICATION</span>
          </div>
        </div>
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
        <section className="panel contact-form-panel">
          <div className="panel-heading"><div><h2>Send a message</h2><p>Messages are delivered directly to the administrator inbox.</p></div></div>
          <form className="report-form" onSubmit={submit}>
            <label htmlFor="contact-name">Your name<input id="contact-name" maxLength={100} minLength={2} placeholder="Enter your full name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required /></label>
            <label htmlFor="contact-email">Email address<input id="contact-email" type="email" maxLength={254} placeholder="you@campus.edu" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required /></label>
            <label htmlFor="contact-subject">Subject<input id="contact-subject" maxLength={140} minLength={3} placeholder="Lab access, new workstation, or account help" value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} required /></label>
            <label htmlFor="contact-message">Message<textarea id="contact-message" rows="5" maxLength={2000} minLength={10} placeholder="Share details about your campus lab inquiry..." value={form.message} onChange={(event) => setForm({ ...form, message: event.target.value })} required /></label>
            {error && <div className="form-error" role="alert">{error}</div>}
            {sent && <div className="import-summary" role="status">Your message has been sent to the campus administrator.</div>}
            <div className="modal-actions">
              <button className="button button-primary" disabled={busy}>{busy ? 'Sending…' : 'Send message'} <ArrowRight size={15} /></button>
            </div>
          </form>
        </section>

        <aside className="panel contact-aside-card">
          <div className="contact-aside-media">
            <img src={labCampusImg} alt="Campus Engineering Block B building exterior" />
          </div>
          <div className="contact-aside-body">
            <h2>Support desk details</h2>
            <p className="contact-aside-sub">Managed directly by the campus administrator.</p>
            <dl className="contact-details-list">
              <div><dt><Mail size={14} /> Email</dt><dd>{content.contactEmail}</dd></div>
              <div><dt><Phone size={14} /> Phone</dt><dd>{content.contactPhone}</dd></div>
              <div><dt><MapPin size={14} /> Location</dt><dd>{content.contactAddress}</dd></div>
              <div><dt><Clock3 size={14} /> Hours</dt><dd>{content.supportHours}</dd></div>
            </dl>
          </div>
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
  const storyPhoto = isAdmin ? labEquipmentImg : labHeroImg

  return (
    <PublicLayout user={null}>
      <main className="login-page login-page-embedded">
        <section className={`login-story ${isAdmin ? 'login-story-admin' : ''}`}>
          <img
            className="login-story-bg"
            src={storyPhoto}
            alt={isAdmin ? 'Engineering laboratory workstation hardware' : 'Campus laboratory interior'}
          />
          <div className="login-story-scrim" />
          <div className="brand brand-light">
            <span className="brand-mark"><Activity size={19} /></span>
            labpulse<span className="brand-dot">.</span>
          </div>
          <div className="story-copy">
            <div className="eyebrow eyebrow-light">
              <span className="eyebrow-line" /> {isAdmin ? 'ADMINISTRATOR CONTROL' : isRegister ? 'NEW CAMPUS ACCOUNT' : 'CAMPUS USER ACCESS'}
            </div>
            <h1>
              {isAdmin ? <>Manage labs,<br /><em>users &amp; site.</em></> : isRegister ? <>Create your<br /><em>user account.</em></> : <>Every repair<br />has a <em>clear next step.</em></>}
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

          <div className="login-heading" style={{ marginTop: 24 }}>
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
