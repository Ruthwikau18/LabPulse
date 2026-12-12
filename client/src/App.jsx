import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity, ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, Bell, Boxes, Building2,
  Check, CheckCircle2, ChevronRight, CircleHelp, ClipboardList,
  Clock3, Cpu, Download, FileSpreadsheet, Filter, Globe, LayoutDashboard, LogOut, Menu,
  PackagePlus, Paperclip, Pencil, Plus, Search, Settings2, ShieldCheck, SlidersHorizontal,
  Sparkles, Tags, Trash2, UserCheck, UserPlus, UserRound, Users, UserX, Wrench, X,
} from 'lucide-react'
import { io } from 'socket.io-client'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import labHeroImg from './assets/lab-hero.jpg'
import CsvImportModal from './components/CsvImportModal.jsx'
import PriorityBadge from './components/PriorityBadge.jsx'
import AnalyticsPage from './pages/AnalyticsPage.jsx'
import ManageSitePage from './pages/ManageSitePage.jsx'
import { AboutPage, AuthPortalPage, ContactPage, HomePage } from './pages/PublicPages.jsx'
import ReportFaultPage, { FaultReportForm } from './pages/ReportFaultPage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'
import api, { getErrorMessage } from './services/api'
import {
  auditActionLabel, firstName, formatDate, formatDateTime, getGreeting,
  getWorkspacePrefs, prettyRole, shortStatus, timelineTitle, timelineTone,
} from './utils/formatters'
import './styles.css'

const ActivityChart = lazy(() => import('./components/ActivityChart.jsx'))

const navItems = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, roles: ['ADMIN', 'LAB_ASSISTANT', 'TECHNICIAN', 'STUDENT'] },
  { to: '/report', label: 'Report fault', icon: Plus, roles: ['STUDENT', 'ADMIN'] },
  { to: '/issues', label: 'Fault tickets', icon: Wrench, roles: ['ADMIN', 'LAB_ASSISTANT', 'TECHNICIAN', 'STUDENT'] },
  { to: '/equipment', label: 'Equipment', icon: Cpu, roles: ['ADMIN', 'LAB_ASSISTANT', 'TECHNICIAN', 'STUDENT'] },
  { to: '/verification', label: 'Verification', icon: ShieldCheck, roles: ['ADMIN', 'LAB_ASSISTANT'] },
  { to: '/analytics', label: 'Analytics', icon: Activity, roles: ['ADMIN', 'LAB_ASSISTANT'] },
  { to: '/users', label: 'People & access', icon: Users, roles: ['ADMIN'] },
  { to: '/manage-inventory', label: 'Labs & inventory', icon: Building2, roles: ['ADMIN'] },
  { to: '/labs', label: 'Laboratories', icon: Boxes, roles: ['ADMIN'] },
  { to: '/categories', label: 'Fault categories', icon: Tags, roles: ['ADMIN'] },
  { to: '/audit-log', label: 'Audit log', icon: ClipboardList, roles: ['ADMIN'] },
  { to: '/manage-site', label: 'Website & inquiries', icon: Globe, roles: ['ADMIN'] },
  { to: '/my-work', label: 'My repair history', icon: Clock3, roles: ['TECHNICIAN'] },
]

const titleByPath = {
  '/': 'Overview',
  '/report': 'Report equipment fault',
  '/issues': 'Fault tickets',
  '/equipment': 'Equipment',
  '/verification': 'Repair verification',
  '/analytics': 'Insights & reports',
  '/users': 'People & access',
  '/manage-inventory': 'Labs & inventory',
  '/labs': 'Laboratories',
  '/categories': 'Fault categories',
  '/audit-log': 'Audit log',
  '/manage-site': 'Website & inquiries',
  '/my-work': 'My repair history',
  '/profile': 'My profile',
  '/settings': 'Settings',
}

function App() {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('labpulse-user') || 'null') } catch { return null }
  })
  const navigate = useNavigate()

  const signOut = useCallback(() => {
    localStorage.removeItem('labpulse-token')
    localStorage.removeItem('labpulse-user')
    setUser(null)
    navigate('/')
  }, [navigate])

  const updateUser = useCallback((updatedUser) => {
    localStorage.setItem('labpulse-user', JSON.stringify(updatedUser))
    setUser(updatedUser)
  }, [])

  return (
    <Routes>
      <Route path="/about" element={<AboutPage user={user} />} />
      <Route path="/contact" element={<ContactPage user={user} />} />
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <AuthPortalPage initialMode="user" onLogin={setUser} />} />
      <Route path="/admin-login" element={user ? <Navigate to="/" replace /> : <AuthPortalPage initialMode="admin" onLogin={setUser} />} />
      <Route path="/register" element={user ? <Navigate to="/" replace /> : <AuthPortalPage initialMode="register" onLogin={setUser} />} />
      <Route path="*" element={user ? <AppShell user={user} onSignOut={signOut} onProfileUpdated={updateUser} /> : <PublicFallback />} />
    </Routes>
  )
}

function PublicFallback() {
  const { pathname } = useLocation()
  if (pathname !== '/') return <Navigate to="/" replace />
  return <HomePage user={null} />
}

function AppShell({ user, onSignOut, onProfileUpdated }) {
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [showReport, setShowReport] = useState(false)
  const [notice, setNotice] = useState('')
  const [notifications, setNotifications] = useState([])
  const [notifOpen, setNotifOpen] = useState(false)
  const title = location.pathname.startsWith('/issues/') ? 'Ticket details' : titleByPath[location.pathname] || 'LabPulse'

  useEffect(() => {
    const socket = io((import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/+$/, ''), {
      auth: { token: localStorage.getItem('labpulse-token') },
      reconnection: true,
      reconnectionAttempts: 5,
    })
    const onIssueUpdate = (payload) => {
      window.dispatchEvent(new Event('labpulse:refresh'))
      if (payload?.ticketId) {
        setNotifications((current) => [
          {
            key: `${payload.id}-${Date.now()}`,
            issueId: payload.id,
            ticketId: payload.ticketId,
            status: payload.status,
            at: new Date().toISOString(),
            read: false,
          },
          ...current.slice(0, 14),
        ])
        if (getWorkspacePrefs().liveToasts) {
          setNotice(`Ticket ${payload.ticketId} moved to ${shortStatus(payload.status)}.`)
        }
      }
    }
    socket.on('issue:update', onIssueUpdate)
    return () => { socket.off('issue:update', onIssueUpdate); socket.disconnect() }
  }, [])

  useEffect(() => {
    window.addEventListener('labpulse:auth-expired', onSignOut)
    return () => window.removeEventListener('labpulse:auth-expired', onSignOut)
  }, [onSignOut])

  useEffect(() => {
    if (!notice) return undefined
    const timer = window.setTimeout(() => setNotice(''), 3600)
    return () => window.clearTimeout(timer)
  }, [notice])

  const unreadCount = notifications.filter((item) => !item.read).length
  const menu = navItems.filter((item) => item.roles.includes(user.role))
  const initial = (user.name || user.email || 'U').trim().charAt(0).toUpperCase()

  function markAllRead() {
    setNotifications((current) => current.map((item) => ({ ...item, read: true })))
  }

  return (
    <div className="app-frame">
      {sidebarOpen && <button className="mobile-backdrop" aria-label="Close menu" onClick={() => setSidebarOpen(false)} />}
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <Link className="brand" to="/" onClick={() => setSidebarOpen(false)}><span className="brand-mark"><Activity size={18} /></span>labpulse<span className="brand-dot">.</span></Link>
        <div className="workspace-switch"><span className="workspace-avatar">C</span><span className="workspace-copy"><b>Your Campus</b><small>Operations workspace</small></span></div>
        <div className="nav-section-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          {menu.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'} onClick={() => setSidebarOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'nav-active' : ''}`}><Icon size={18} strokeWidth={1.8} /><span>{label}</span></NavLink>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="uptime-card"><span className="uptime-icon"><Sparkles size={16} /></span><div><b>Keep your labs ready</b><small>Every update brings clarity.</small></div></div>
          <NavLink to="/profile" onClick={() => setSidebarOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'nav-active' : ''}`}><UserRound size={18} /><span>My profile</span></NavLink>
          <NavLink to="/settings" onClick={() => setSidebarOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'nav-active' : ''}`}><Settings2 size={18} /><span>Settings</span></NavLink>
          <div className="profile-row"><span className="avatar">{initial}</span><span className="profile-copy"><b>{user.name || user.email}</b><small>{prettyRole(user.role)}</small></span><button aria-label="Sign out" className="icon-button profile-action" onClick={onSignOut}><LogOut size={16} /></button></div>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left"><button className="mobile-menu icon-button" aria-label="Open menu" onClick={() => setSidebarOpen(true)}><Menu size={20} /></button><div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} /><b>{title}</b></div></div>
          <div className="topbar-right">
            <label className="global-search"><Search size={16} /><input placeholder="Search..." value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search current page" /></label>
            <div className="notification-wrap">
              <button
                className="icon-button notification-button"
                aria-label="Notifications"
                aria-expanded={notifOpen}
                onClick={() => setNotifOpen((open) => !open)}
              >
                <Bell size={18} />
                {unreadCount > 0 && <span className="notification-dot">{unreadCount}</span>}
              </button>
              {notifOpen && (
                <div className="notification-popover" role="region" aria-label="Live ticket notifications">
                  <div className="notification-popover-head">
                    <b>Live updates</b>
                    {notifications.length > 0 && (
                      <button type="button" className="text-button" onClick={markAllRead}>Mark all read</button>
                    )}
                  </div>
                  {notifications.length ? (
                    <div className="notification-popover-list">
                      {notifications.map((item) => (
                        <Link
                          key={item.key}
                          to={`/issues/${item.issueId}`}
                          className={`notification-item ${item.read ? '' : 'notification-item-unread'}`}
                          onClick={() => {
                            setNotifications((current) => current.map((entry) => entry.key === item.key ? { ...entry, read: true } : entry))
                            setNotifOpen(false)
                          }}
                        >
                          <div className="notification-item-top">
                            <b>{item.ticketId}</b>
                            <time dateTime={item.at}>{formatDateTime(item.at)}</time>
                          </div>
                          <small>Status updated to {shortStatus(item.status)}</small>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <div className="notification-empty">
                      No live updates yet in this session. Ticket changes will appear here automatically.
                    </div>
                  )}
                </div>
              )}
            </div>
            <span className="topbar-divider" />
            <span className="avatar avatar-small">{initial}</span>
          </div>
        </header>
        <Routes>
          <Route path="/" element={<Dashboard user={user} search={query} onReport={() => setShowReport(true)} />} />
          <Route path="/report" element={user.role === 'STUDENT' || user.role === 'ADMIN' ? <ReportFaultPage notify={setNotice} /> : <RestrictedPage />} />
          <Route path="/issues" element={<IssuesPage user={user} search={query} onReport={() => setShowReport(true)} notify={setNotice} />} />
          <Route path="/issues/:id" element={<IssueDetailPage user={user} notify={setNotice} />} />
          <Route path="/equipment" element={<EquipmentPage user={user} search={query} />} />
          <Route path="/verification" element={user.role === 'ADMIN' || user.role === 'LAB_ASSISTANT' ? <VerificationPage notify={setNotice} search={query} /> : <RestrictedPage />} />
          <Route path="/analytics" element={user.role === 'ADMIN' || user.role === 'LAB_ASSISTANT' ? <AnalyticsPage user={user} search={query} notify={setNotice} /> : <RestrictedPage />} />
          <Route path="/users" element={user.role === 'ADMIN' ? <UsersPage user={user} search={query} notify={setNotice} /> : <RestrictedPage />} />
          <Route path="/manage-inventory" element={user.role === 'ADMIN' ? <ManageInventoryPage search={query} notify={setNotice} /> : <RestrictedPage />} />
          <Route path="/labs" element={user.role === 'ADMIN' ? <LabsPage search={query} notify={setNotice} /> : <RestrictedPage />} />
          <Route path="/categories" element={user.role === 'ADMIN' ? <CategoriesPage search={query} notify={setNotice} /> : <RestrictedPage />} />
          <Route path="/audit-log" element={user.role === 'ADMIN' ? <AuditLogPage search={query} /> : <RestrictedPage />} />
          <Route path="/manage-site" element={user.role === 'ADMIN' ? <ManageSitePage notify={setNotice} /> : <RestrictedPage />} />
          <Route path="/my-work" element={user.role === 'TECHNICIAN' ? <TechnicianHistoryPage user={user} search={query} notify={setNotice} /> : <RestrictedPage />} />
          <Route path="/profile" element={<ProfilePage user={user} onUpdated={onProfileUpdated} notify={setNotice} />} />
          <Route path="/settings" element={<SettingsPage user={user} notify={setNotice} />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      {showReport && <ReportModal onClose={() => setShowReport(false)} onCreated={(created) => { setShowReport(false); setNotice(`Fault reported (${created.ticketId}). Your ticket is now in the queue.`); window.dispatchEvent(new Event('labpulse:refresh')) }} />}
      {notice && <div className="toast" role="status"><CheckCircle2 size={17} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss notification"><X size={15} /></button></div>}
    </div>
  )
}

function PageHeading({ eyebrow, title, description, action }) {
  return <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line" />{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>
}

function Dashboard({ user, search, onReport }) {
  const [summary, setSummary] = useState(null)
  const [issues, setIssues] = useState([])
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try {
      const [summaryResponse, issueResponse] = await Promise.all([
        api.get('/api/analytics/summary'),
        api.get('/api/issues', { params: { limit: 6, sort: 'updated' } }),
      ])
      setSummary(summaryResponse.data.data)
      setIssues(issueResponse.data.data.items)
    } catch (error) {
      setLoadError(getErrorMessage(error))
      setSummary(null)
      setIssues([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    const listener = () => refresh()
    window.addEventListener('labpulse:refresh', listener)
    Promise.resolve().then(() => { if (active) refresh() })
    return () => { active = false; window.removeEventListener('labpulse:refresh', listener) }
  }, [refresh])

  const filteredIssues = useMemo(() => issues.filter((issue) => `${issue.ticketId} ${issue.equipment?.name} ${issue.lab?.name} ${issue.category?.name}`.toLowerCase().includes(search.toLowerCase())), [issues, search])
  const data = summary?.weeklyTrend || []
  const isStudent = user.role === 'STUDENT'
  const dashboardCopy = {
    STUDENT: { eyebrow: 'MY CAMPUS', description: 'Track your reports and find equipment ready for use.' },
    TECHNICIAN: { eyebrow: 'SERVICE WORKSPACE', description: 'Review claimable tickets and keep assigned repairs moving.' },
    LAB_ASSISTANT: { eyebrow: 'CAMPUS OPERATIONS', description: 'Review lab readiness and verify completed repairs.' },
    ADMIN: { eyebrow: 'CAMPUS OPERATIONS', description: 'Here’s the latest across your campus labs.' },
  }[user.role] || { eyebrow: 'CAMPUS OPERATIONS', description: 'Here’s the latest across your campus labs.' }
  const stats = [
    { label: isStudent ? 'My open reports' : 'Open tickets', value: summary?.openFaults, caption: isStudent ? 'Waiting for a technician' : 'Awaiting a technician', icon: Wrench, tone: 'amber', trend: summary?.openChange },
    { label: isStudent ? 'My reports in repair' : 'Being repaired', value: summary?.underRepair, caption: 'Currently in progress', icon: Settings2, tone: 'blue' },
    { label: isStudent ? 'My reports to verify' : 'Ready to verify', value: summary?.pendingVerification, caption: 'Needs an independent check', icon: ShieldCheck, tone: 'violet' },
    { label: isStudent ? 'Resolved this month' : 'Verified this month', value: summary?.resolvedThisMonth, caption: isStudent ? 'Your equipment back in service' : 'Back in service', icon: CheckCircle2, tone: 'green', trend: summary?.resolvedChange },
  ]

  return <div className="page-content">
    <PageHeading eyebrow={dashboardCopy.eyebrow} title={`Good ${getGreeting()}, ${firstName(user.name)}.`} description={dashboardCopy.description} action={(isStudent || user.role === 'ADMIN') && <button className="button button-primary" onClick={onReport}><Plus size={17} /> Report a fault</button>} />
    {loadError && <ConnectionNotice message={loadError} onRetry={refresh} />}
    <div className="welcome-strip">
      <div className="welcome-icon"><Activity size={18} /></div>
      <div><b>Your labs, at a glance.</b><span>Every ticket has an owner. Every repair gets verified.</span></div>
      <img className="welcome-thumb" src={labHeroImg} alt="Campus engineering laboratory overview" />
      <Link to="/issues">View all tickets <ArrowRight size={15} /></Link>
      <div className="welcome-decoration" />
    </div>
    <section className="stats-grid" aria-label="Ticket summary">
      {stats.map((stat) => <StatCard key={stat.label} {...stat} loading={loading} />)}
    </section>
    <section className="dashboard-grid">
      <div className="panel trend-panel">
        <div className="panel-heading"><div><h2>Ticket activity</h2><p>Reported and resolved · last 7 days</p></div><span className="period-label">Last 7 days</span></div>
        {loading ? <ChartSkeleton /> : data.length ? <Suspense fallback={<ChartSkeleton />}><ActivityChart data={data} /></Suspense> : <EmptyState icon={Activity} title="Your activity will appear here" text="Once tickets are reported, you’ll see the campus repair rhythm take shape." />}
        <div className="chart-legend"><span><i className="legend-dot teal-dot" />Reported</span><span><i className="legend-dot gray-dot" />Resolved</span><span className="chart-note">Campus records</span></div>
      </div>
      <div className="panel health-panel">
        <div className="panel-heading"><div><h2>Lab health</h2><p>Equipment ready for use</p></div><Link className="icon-button" aria-label="Open equipment" title="Open equipment" to="/equipment"><Boxes size={17} /></Link></div>
        {loading ? <div className="health-loading"><span /><span /><span /></div> : summary?.labHealth?.length ? <div className="health-list">{summary.labHealth.map((lab) => <div className="health-row" key={lab.labId}><div className="health-lab"><span className="lab-icon"><Cpu size={15} /></span><span><b>{lab.name}</b><small>{lab.available} of {lab.total} available</small></span></div><div className="health-progress"><span style={{ width: `${lab.total ? Math.round(lab.available / lab.total * 100) : 0}%` }} /></div><b className="health-percent">{lab.total ? Math.round(lab.available / lab.total * 100) : 0}%</b></div>)}</div> : <EmptyState icon={Boxes} title="No lab inventory yet" text="Lab readiness will show here when equipment is added." compact />}
        <Link className="panel-footer-link" to="/equipment">Browse equipment <ArrowRight size={15} /></Link>
      </div>
    </section>
    <section className="panel tickets-panel">
      <div className="panel-heading"><div><h2>{isStudent ? 'My latest reports' : 'Latest tickets'}</h2><p>{isStudent ? 'Your recent fault reports' : 'Recent reports from across campus'}</p></div><Link className="subtle-link" to="/issues">{isStudent ? 'My tickets' : 'All tickets'} <ArrowRight size={15} /></Link></div>
      {filteredIssues.length ? <TicketTable issues={filteredIssues.slice(0, 5)} /> : <EmptyState icon={Wrench} title={search ? 'No matching tickets' : isStudent ? 'No reports yet' : 'A clear queue is a good start'} text={search ? 'Try another search term.' : isStudent ? 'Report an equipment issue to start tracking its repair here.' : 'There are no reported faults to show right now.'} action={!search && isStudent && <button className="text-button" onClick={onReport}>Report a fault <ArrowRight size={14} /></button>} />}
    </section>
    <div className="dashboard-footnote"><span>Timestamps and status are sourced from campus records.</span><span>Updates sync as repairs move forward</span></div>
  </div>
}

function StatCard({ label, value, caption, icon: Icon, tone, trend, loading }) {
  return <article className="stat-card"><div className={`stat-icon ${tone}`}><Icon size={18} strokeWidth={1.9} /></div><div className="stat-label">{label}<span className="stat-info" title={caption}><CircleHelp size={13} /></span></div>{loading ? <div className="stat-skeleton" /> : <div className="stat-value">{value ?? '—'}</div>}<div className="stat-bottom"><span>{caption}</span>{trend != null && <span className={`stat-trend ${trend >= 0 ? 'trend-up' : 'trend-down'}`}>{trend >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{Math.abs(trend)}%</span>}</div></article>
}

function IssuesPage({ user, search, onReport, notify }) {
  const [issues, setIssues] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('ALL')
  const [priorityFilter, setPriorityFilter] = useState('ALL')
  const [sortBy, setSortBy] = useState('updated')
  const [techScope, setTechScope] = useState('all')
  const [actionId, setActionId] = useState('')
  const [repairIssue, setRepairIssue] = useState(null)
  const [exporting, setExporting] = useState(false)
  const limit = getWorkspacePrefs().pageSize
  const totalPages = Math.max(1, Math.ceil(total / limit))

  const reload = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const params = {
        limit,
        page,
        status: filter === 'ALL' ? undefined : filter,
        ...(priorityFilter !== 'ALL' ? { priority: priorityFilter } : {}),
        ...(sortBy !== 'updated' ? { sort: sortBy } : {}),
        ...(user.role === 'TECHNICIAN' && techScope !== 'all' ? { scope: techScope } : {}),
        ...(search.trim() ? { search: search.trim() } : {}),
      }
      const { data } = await api.get('/api/issues', { params })
      setIssues(data.data.items)
      setTotal(data.data.total ?? data.data.items.length)
    } catch (requestError) {
      setIssues([])
      setTotal(0)
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [filter, limit, page, priorityFilter, search, sortBy, techScope, user.role])

  useEffect(() => {
    let active = true
    const listener = () => reload()
    window.addEventListener('labpulse:refresh', listener)
    Promise.resolve().then(() => { if (active) reload() })
    return () => { active = false; window.removeEventListener('labpulse:refresh', listener) }
  }, [reload])

  const visible = issues.filter((issue) => `${issue.ticketId} ${issue.equipment?.name} ${issue.lab?.name} ${issue.category?.name}`.toLowerCase().includes(search.toLowerCase()))

  async function performAction(issue, action) {
    if (action === 'complete') {
      setRepairIssue(issue)
      return
    }
    setActionId(issue._id)
    try {
      if (action === 'claim') await api.post(`/api/issues/${issue._id}/claim`)
      else if (action === 'start') await api.post(`/api/issues/${issue._id}/start-repair`)
      else if (action === 'delete') {
        if (!window.confirm(`Delete ticket ${issue.ticketId}? This removes its timeline and restores the equipment if open.`)) return
        await api.delete(`/api/issues/${issue._id}`)
        await reload()
        notify(`Ticket ${issue.ticketId} deleted.`)
        return
      }
      await reload()
      notify('Ticket updated. The repair history has been recorded.')
    } catch (requestError) { setError(getErrorMessage(requestError)) }
    finally { setActionId('') }
  }

  async function exportTickets() {
    setExporting(true)
    setError('')
    try {
      const params = {
        status: filter === 'ALL' ? undefined : filter,
        ...(priorityFilter !== 'ALL' ? { priority: priorityFilter } : {}),
      }
      const { data } = await api.get('/api/issues/export.csv', {
        params,
        responseType: 'blob',
      })
      const url = window.URL.createObjectURL(data)
      const link = document.createElement('a')
      link.href = url
      link.download = `labpulse-tickets-${new Date().toISOString().slice(0, 10)}.csv`
      link.hidden = true
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => window.URL.revokeObjectURL(url), 0)
      notify('Ticket CSV downloaded.')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setExporting(false)
    }
  }

  const pageTitle = user.role === 'STUDENT' ? 'My reported issues' : user.role === 'TECHNICIAN' ? 'Service queue & assigned work' : 'Fault tickets'
  const pageDesc = user.role === 'STUDENT'
    ? 'Track every fault you’ve submitted and watch repairs move through independent verification.'
    : 'Follow every eligible report from first check to verified repair.'

  return <div className="page-content">
    <PageHeading eyebrow="SERVICE DESK" title={pageTitle} description={pageDesc} action={<div className="issue-heading-actions">{user.role === 'ADMIN' && <button className="button button-secondary" disabled={exporting} onClick={exportTickets}><Download size={15} />{exporting ? 'Preparing…' : 'Export CSV'}</button>}{(user.role === 'STUDENT' || user.role === 'ADMIN') && <button className="button button-primary" onClick={onReport}><Plus size={17} /> Report a fault</button>}</div>} />
    {error && <ConnectionNotice message={error} onRetry={reload} />}
    <div className="panel listing-panel">
      {user.role === 'TECHNICIAN' && (
        <div className="scope-tabs" role="tablist" aria-label="Technician queue view">
          {[
            ['all', 'All eligible'],
            ['queue', 'Available queue'],
            ['assigned', 'My assigned'],
          ].map(([key, label]) => (
            <button
              key={key}
              className={techScope === key ? 'filter-tab tab-active' : 'filter-tab'}
              onClick={() => { setTechScope(key); setPage(1) }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <div className="list-toolbar">
        <div className="filter-tabs">
          {['ALL', 'REPORTED', 'UNDER_REPAIR', 'REPAIR_COMPLETED_PENDING_VERIFICATION', 'VERIFIED'].map((state) => (
            <button
              key={state}
              className={filter === state ? 'filter-tab tab-active' : 'filter-tab'}
              onClick={() => { setFilter(state); setPage(1) }}
            >
              {state === 'ALL' ? 'All tickets' : shortStatus(state)}
              {state === 'ALL' && <span className="tab-count">{total}</span>}
            </button>
          ))}
        </div>
        <div className="toolbar-controls">
          <select className="toolbar-select" aria-label="Filter by priority" value={priorityFilter} onChange={(event) => { setPriorityFilter(event.target.value); setPage(1) }}>
            <option value="ALL">All priorities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
          <select className="toolbar-select" aria-label="Sort tickets" value={sortBy} onChange={(event) => { setSortBy(event.target.value); setPage(1) }}>
            <option value="updated">Sort: Recently updated</option>
            <option value="newest">Sort: Newest first</option>
            <option value="oldest">Sort: Oldest first</option>
            <option value="priority">Sort: Highest priority</option>
          </select>
          <button className="button button-secondary button-small" onClick={reload}><SlidersHorizontal size={15} /> Refresh</button>
        </div>
      </div>
      {loading ? <div className="table-loading"><span /><span /><span /><span /></div> : visible.length ? <TicketTable issues={visible} action={(issue) => <IssueAction issue={issue} user={user} busy={actionId === issue._id} onAction={performAction} />} /> : <EmptyState icon={Wrench} title={search ? 'No matching tickets' : 'No tickets in this view'} text={search ? 'Try another search term.' : 'When a fault is reported, it will appear here with a clear next step.'} />}
      <div className="table-footer">
        <span>Showing {visible.length} of {total} {total === 1 ? 'ticket' : 'tickets'}</span>
        <div className="audit-pagination">
          <button className="text-button" disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)}>Previous</button>
          <span>Page {page} of {totalPages}</span>
          <button className="text-button" disabled={page >= totalPages || loading} onClick={() => setPage((current) => current + 1)}>Next</button>
        </div>
      </div>
    </div>
    {repairIssue && <RepairModal issue={repairIssue} onClose={() => setRepairIssue(null)} onCreated={async () => { setRepairIssue(null); await reload(); notify('Repair submitted for an independent verification.') }} />}
  </div>
}

function IssueAction({ issue, user, busy, onAction }) {
  if (user.role === 'TECHNICIAN') {
    if (issue.status === 'REPORTED' && !issue.assignedTechnician) return <button className="button button-secondary button-small" disabled={busy} onClick={() => onAction(issue, 'claim')}>{busy ? 'Working…' : 'Claim ticket'}</button>
    if (issue.status === 'ACKNOWLEDGED') return <button className="button button-secondary button-small" disabled={busy} onClick={() => onAction(issue, 'start')}>Start repair</button>
    if (issue.status === 'UNDER_REPAIR') return <button className="button button-primary button-small" disabled={busy} onClick={() => onAction(issue, 'complete')}>Submit repair</button>
  }
  if (user.role === 'ADMIN') {
    return (
      <div className="account-action-buttons">
        <Link className="text-button" to={`/issues/${issue._id}`}>Details <ArrowRight size={13} /></Link>
        <button className="button button-small button-danger-ghost" disabled={busy} onClick={() => onAction(issue, 'delete')}>
          <Trash2 size={13} /> Delete
        </button>
      </div>
    )
  }
  return <Link className="text-button" to={`/issues/${issue._id}`}>Details <ArrowRight size={13} /></Link>
}

function TicketTable({ issues, action }) {
  return <div className="table-scroll"><table className="data-table"><thead><tr><th>TICKET</th><th>EQUIPMENT</th><th>LAB</th><th>FAULT TYPE</th><th>PRIORITY</th><th>REPORTED</th><th>STATUS</th>{action && <th><span className="sr-only">Action</span></th>}</tr></thead><tbody>
    {issues.map((issue) => <tr key={issue._id}><td><Link className="ticket-id ticket-id-link" to={`/issues/${issue._id}`}>{issue.ticketId}</Link>{issue.hasAttachment && <span className="attachment-chip" title="Image attached"><Paperclip size={10} /> Photo</span>}<small className="table-sub">{issue.reporter?.name || 'Reported by student'}</small></td><td><span className="equipment-cell"><span className="table-icon"><Cpu size={15} /></span><b>{issue.equipment?.name || 'Equipment'}</b></span><small className="table-sub">{issue.equipment?.assetTag || '—'}</small></td><td>{issue.lab?.name || '—'}</td><td>{issue.category?.name || issue.categoryName || 'Other'}</td><td><PriorityBadge priority={issue.priority} /></td><td>{formatDate(issue.createdAt)}</td><td><StatusBadge status={issue.status} /></td>{action && <td className="action-cell">{action(issue)}</td>}</tr>)}
  </tbody></table></div>
}

function IssueDetailPage({ user, notify }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const [issue, setIssue] = useState(null)
  const [attachmentUrl, setAttachmentUrl] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [showRepairModal, setShowRepairModal] = useState(false)
  const [showRejectModal, setShowRejectModal] = useState(false)

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get(`/api/issues/${id}`)
      setIssue(data.data)
      if (data.data?.hasAttachment) {
        try {
          const imgResponse = await api.get(`/api/issues/${id}/attachment`, { responseType: 'blob' })
          setAttachmentUrl((prev) => {
            if (prev) URL.revokeObjectURL(prev)
            return URL.createObjectURL(imgResponse.data)
          })
        } catch {
          setAttachmentUrl('')
        }
      } else {
        setAttachmentUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev)
          return ''
        })
      }
    } catch (requestError) {
      setIssue(null)
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    const listener = () => reload()
    window.addEventListener('labpulse:refresh', listener)
    Promise.resolve().then(reload)
    return () => {
      window.removeEventListener('labpulse:refresh', listener)
    }
  }, [reload])

  useEffect(() => () => {
    if (attachmentUrl) URL.revokeObjectURL(attachmentUrl)
  }, [attachmentUrl])

  async function runAction(endpoint, payload, successMessage) {
    setBusy(true)
    setError('')
    try {
      await api.post(endpoint, payload)
      await reload()
      if (notify) notify(successMessage)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  const assignedId = issue?.assignedTechnician?._id || issue?.assignedTechnician
  const isTechOwner = user?.role === 'TECHNICIAN' && String(assignedId) === String(user?.id)
  const canClaim = user?.role === 'TECHNICIAN' && issue?.status === 'REPORTED' && !assignedId
  const canStart = isTechOwner && issue?.status === 'ACKNOWLEDGED'
  const canSubmitRepair = isTechOwner && issue?.status === 'UNDER_REPAIR'
  const canVerify = ['LAB_ASSISTANT', 'ADMIN'].includes(user?.role)
    && issue?.status === 'REPAIR_COMPLETED_PENDING_VERIFICATION'
    && String(assignedId) !== String(user?.id)
  const canDelete = user?.role === 'ADMIN'

  async function deleteTicket() {
    if (!issue || !window.confirm(`Delete ticket ${issue.ticketId}?`)) return
    setBusy(true)
    setError('')
    try {
      await api.delete(`/api/issues/${issue._id}`)
      if (notify) notify(`Ticket ${issue.ticketId} deleted.`)
      navigate('/issues')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return <div className="page-content">
    <Link className="back-link" to="/issues"><ArrowLeft size={14} /> Back to tickets</Link>
    <PageHeading eyebrow="TICKET HISTORY" title={issue?.ticketId || 'Ticket details'} description={issue ? `${issue.equipment?.name || 'Equipment'} · ${issue.lab?.name || 'Laboratory'}` : 'Review the report and each recorded repair handoff.'} action={issue && <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><PriorityBadge priority={issue.priority} /><StatusBadge status={issue.status} /></div>} />
    {error && <ConnectionNotice message={error} onRetry={reload} />}
    {loading && <div className="detail-loading" aria-label="Loading ticket details"><span /><span /></div>}
    {!loading && issue && <div className="ticket-detail-grid">
      <div className="ticket-detail-main">
        <section className="panel detail-panel">
          <div className="panel-heading"><div><h2>Reported fault</h2><p>Submitted {formatDateTime(issue.createdAt)}</p></div></div>
          <p className="fault-description">{issue.description}</p>
          <div className="ticket-facts">
            <div><small>Reported by</small><b>{issue.reporter?.name || 'Campus user'}</b></div>
            <div><small>Laboratory</small><b>{issue.lab?.name || '—'}{issue.lab?.code ? ` · ${issue.lab.code}` : ''}</b></div>
            <div><small>Equipment</small><b>{issue.equipment?.name || '—'}{issue.equipment?.assetTag ? ` · ${issue.equipment.assetTag}` : ''}</b></div>
            <div><small>Fault category</small><b>{issue.category?.name || 'Other'}</b></div>
            <div><small>Assigned technician</small><b>{issue.assignedTechnician?.name || 'Waiting for a claim'}</b></div>
            <div><small>Equipment status</small><b>{shortStatus(issue.equipment?.status || 'Unknown')}</b></div>
          </div>

          {issue.hasAttachment && attachmentUrl && (
            <div className="attachment-block">
              <small>ATTACHED EVIDENCE</small>
              <div className="attachment-preview-frame">
                <img src={attachmentUrl} alt={issue.attachmentMeta?.originalName || 'Reported fault photo'} />
                <span>{issue.attachmentMeta?.originalName || 'Fault photo'}</span>
              </div>
            </div>
          )}

          {(canClaim || canStart || canSubmitRepair || canVerify || canDelete) && (
            <div className="detail-actions-bar">
              {canClaim && <button className="button button-primary button-small" disabled={busy} onClick={() => runAction(`/api/issues/${issue._id}/claim`, undefined, 'Ticket claimed.')}>Claim ticket</button>}
              {canStart && <button className="button button-primary button-small" disabled={busy} onClick={() => runAction(`/api/issues/${issue._id}/start-repair`, undefined, 'Repair started.')}>Start repair</button>}
              {canSubmitRepair && <button className="button button-primary button-small" disabled={busy} onClick={() => setShowRepairModal(true)}>Submit repair</button>}
              {canVerify && (
                <>
                  <button className="button button-secondary button-small reject-button" disabled={busy} onClick={() => setShowRejectModal(true)}>Needs more work</button>
                  <button className="button button-primary button-small" disabled={busy} onClick={() => runAction(`/api/issues/${issue._id}/verify`, { approved: true }, 'Repair verified. Equipment is back in service.')}><Check size={14} /> Approve repair</button>
                </>
              )}
              {canDelete && <button className="button button-small button-danger-ghost" disabled={busy} onClick={deleteTicket}><Trash2 size={13} /> Delete ticket</button>}
            </div>
          )}
        </section>
        {(issue.diagnosis || issue.repairAction) && <section className="panel detail-panel repair-detail-panel">
          <div className="panel-heading"><div><h2>Repair notes</h2><p>Recorded by the assigned technician</p></div><Wrench size={17} /></div>
          {issue.diagnosis && <div className="repair-note-block"><small>DIAGNOSIS</small><p>{issue.diagnosis}</p></div>}
          {issue.repairAction && <div className="repair-note-block"><small>REPAIR PERFORMED</small><p>{issue.repairAction}</p></div>}
        </section>}
        {issue.verifications?.length > 0 && (
          <section className="panel detail-panel">
            <div className="panel-heading"><div><h2>Verification checks</h2><p>Independent inspection log</p></div><ShieldCheck size={17} style={{ color: '#799189' }} /></div>
            {issue.verifications.map((ver) => (
              <div className="repair-note-block" key={ver._id}>
                <small>{ver.approved ? 'APPROVED' : 'RETURNED'} · {formatDateTime(ver.verifiedAt)}</small>
                <p><b>{ver.verifier?.name || 'Verifier'}</b>{ver.reason ? ` — ${ver.reason}` : ' — Repair confirmed operational.'}</p>
              </div>
            ))}
          </section>
        )}
      </div>
      <section className="panel ticket-history-panel">
        <div className="panel-heading"><div><h2>Activity timeline</h2><p>{issue.history?.length || 0} recorded {issue.history?.length === 1 ? 'update' : 'updates'}</p></div><Clock3 size={16} /></div>
        {issue.history?.length ? <ol className="ticket-timeline">{issue.history.map((entry, index) => <li className="timeline-event" key={`${entry._id || entry.to}-${index}`}>
          <span className={`timeline-marker ${timelineTone(entry.to)}`}>{entry.to === 'VERIFIED' ? <Check size={13} /> : <Clock3 size={13} />}</span>
          <div className="timeline-content">
            <div className="timeline-title-row"><b>{timelineTitle(entry)}</b><time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt)}</time></div>
            <small>{entry.actor?.name || 'Campus team'}{entry.actor?.role ? ` · ${prettyRole(entry.actor.role)}` : ''}</small>
            {entry.note && <p>{entry.note}</p>}
          </div>
        </li>)}</ol> : <EmptyState icon={Clock3} title="No activity recorded" text="Ticket updates will appear here as work progresses." compact />}
      </section>
    </div>}
    {showRepairModal && issue && <RepairModal issue={issue} onClose={() => setShowRepairModal(false)} onCreated={async () => { setShowRepairModal(false); await reload(); if (notify) notify('Repair submitted for independent verification.') }} />}
    {showRejectModal && issue && <RejectVerificationModal issue={issue} busy={busy} onClose={() => setShowRejectModal(false)} onSubmit={async (reason) => { setShowRejectModal(false); await runAction(`/api/issues/${issue._id}/verify`, { approved: false, reason }, 'Repair returned to the technician with your note.') }} />}
  </div>
}

function EquipmentPage({ user, search }) {
  const [equipment, setEquipment] = useState([])
  const [labs, setLabs] = useState([])
  const [status, setStatus] = useState('ALL')
  const [labFilter, setLabFilter] = useState('ALL')
  const [sortBy, setSortBy] = useState('name')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const reload = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [items, labItems] = await Promise.all([api.get('/api/equipment', { params: { limit: 200 } }), api.get('/api/labs')])
      setEquipment(items.data.data.items); setLabs(labItems.data.data.items)
    } catch (requestError) { setEquipment([]); setLabs([]); setError(getErrorMessage(requestError)) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => {
    let active = true
    const listener = () => reload()
    window.addEventListener('labpulse:refresh', listener)
    Promise.resolve().then(() => { if (active) reload() })
    return () => { active = false; window.removeEventListener('labpulse:refresh', listener) }
  }, [reload])

  const visible = equipment
    .filter((item) =>
      (status === 'ALL' || item.status === status)
      && (labFilter === 'ALL' || item.lab?._id === labFilter || item.lab === labFilter)
      && `${item.name} ${item.assetTag} ${item.lab?.name} ${item.type || ''}`.toLowerCase().includes(search.toLowerCase()),
    )
    .sort((a, b) => sortBy === 'updated'
      ? new Date(b.updatedAt) - new Date(a.updatedAt)
      : sortBy === 'status'
        ? a.status.localeCompare(b.status) || a.name.localeCompare(b.name)
        : a.name.localeCompare(b.name))

  const canReport = user?.role === 'STUDENT' || user?.role === 'ADMIN'

  return <div className="page-content">
    <PageHeading eyebrow="ASSET REGISTER" title="Equipment" description="A clear view of what’s ready, what’s not, and where it belongs." action={<button className="button button-secondary" onClick={reload}><Filter size={16} /> Refresh inventory</button>} />
    {error && <ConnectionNotice message={error} onRetry={reload} />}
    <div className="equipment-summary"><div className="equipment-summary-item"><span className="summary-dot green" /><span><b>{equipment.filter((item) => item.status === 'AVAILABLE').length}</b><small>Available</small></span></div><div className="equipment-summary-item"><span className="summary-dot amber" /><span><b>{equipment.filter((item) => item.status !== 'AVAILABLE').length}</b><small>Needs attention</small></span></div><div className="equipment-summary-item"><span className="summary-labs"><Boxes size={17} /></span><span><b>{labs.length}</b><small>Active labs</small></span></div></div>
    <div className="panel listing-panel">
      <div className="list-toolbar">
        <div className="filter-tabs">{['ALL', 'AVAILABLE', 'FAULTY', 'UNDER_REPAIR', 'PENDING_VERIFICATION'].map((value) => <button key={value} onClick={() => setStatus(value)} className={`filter-tab ${status === value ? 'tab-active' : ''}`}>{value === 'ALL' ? 'All equipment' : shortStatus(value)}</button>)}</div>
        <div className="toolbar-controls">
          <select className="toolbar-select" aria-label="Filter equipment by lab" value={labFilter} onChange={(event) => setLabFilter(event.target.value)}>
            <option value="ALL">All labs</option>
            {labs.map((lab) => <option key={lab._id} value={lab._id}>{lab.name}</option>)}
          </select>
          <select className="toolbar-select" aria-label="Sort equipment" value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
            <option value="name">Sort: Name</option>
            <option value="status">Sort: Status</option>
            <option value="updated">Sort: Recently updated</option>
          </select>
          <span className="inventory-count">{visible.length} assets</span>
        </div>
      </div>
      {loading ? <div className="table-loading"><span /><span /><span /><span /></div> : visible.length ? <div className="table-scroll"><table className="data-table"><thead><tr><th>EQUIPMENT</th><th>ASSET TAG</th><th>LAB</th><th>TYPE</th><th>STATUS</th><th>LAST UPDATED</th>{canReport && <th><span className="sr-only">Report</span></th>}</tr></thead><tbody>{visible.map((item) => <tr key={item._id}><td><span className="equipment-cell"><span className="table-icon"><Cpu size={15} /></span><b>{item.name}</b></span></td><td className="ticket-id">{item.assetTag}</td><td>{item.lab?.name || '—'}</td><td>{item.type || 'Computer'}</td><td><StatusBadge status={item.status} /></td><td>{formatDate(item.updatedAt)}</td>{canReport && <td className="action-cell">{item.status === 'AVAILABLE' ? <Link className="button button-secondary button-small" to={`/report?labId=${item.lab?._id || item.lab}&equipmentId=${item._id}`}>Report fault</Link> : <span className="muted-dash">In workflow</span>}</td>}</tr>)}</tbody></table></div> : <EmptyState icon={Boxes} title="No equipment to display" text="Equipment records will appear after your campus administrator adds the lab inventory." />}
      <div className="table-footer"><span>{visible.length} {visible.length === 1 ? 'asset' : 'assets'} across {labs.length} labs</span><button className="text-button" onClick={reload}>Sync inventory <ArrowRight size={14} /></button></div>
    </div>
  </div>
}

function LabsPage({ search, notify }) {
  const [labs, setLabs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [labModalOpen, setLabModalOpen] = useState(false)
  const [editingLab, setEditingLab] = useState(null)

  const reload = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const { data } = await api.get('/api/labs/manage')
      setLabs(data.data.items)
    } catch (requestError) {
      setLabs([]); setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const listener = () => reload()
    window.addEventListener('labpulse:refresh', listener)
    Promise.resolve().then(reload)
    return () => window.removeEventListener('labpulse:refresh', listener)
  }, [reload])

  const query = search.trim().toLowerCase()
  const visibleLabs = labs.filter((lab) => `${lab.name} ${lab.code} ${lab.building || ''}`.toLowerCase().includes(query))

  async function removeLab(lab) {
    if (!window.confirm(`Delete laboratory "${lab.name}" (${lab.code})?`)) return
    setError('')
    try {
      await api.delete(`/api/labs/${lab._id}`)
      notify(`Laboratory deleted: ${lab.name}.`)
      await reload()
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    }
  }

  return <div className="page-content">
    <PageHeading eyebrow="ADMINISTRATION" title="Laboratories" description="Manage campus laboratories, room codes, and active status." action={<button className="button button-primary" onClick={() => { setEditingLab(null); setLabModalOpen(true) }}><Building2 size={16} /> Add lab</button>} />
    {error && <ConnectionNotice message={error} onRetry={reload} />}
    <section className="panel listing-panel catalog-panel">
      <div className="catalog-section-heading"><div><span className="catalog-section-icon"><Building2 size={17} /></span><div><h2>Laboratory directory</h2><p>{labs.length} locations · inactive labs stay in ticket history</p></div></div><Link className="button button-secondary button-small" to="/manage-inventory">Manage equipment <ArrowRight size={13} /></Link></div>
      {loading ? <div className="table-loading"><span /><span /><span /></div> : visibleLabs.length ? <div className="table-scroll"><table className="data-table catalog-table"><thead><tr><th>LABORATORY</th><th>CODE</th><th>BUILDING</th><th>STATUS</th><th><span className="sr-only">Lab actions</span></th></tr></thead><tbody>
        {visibleLabs.map((lab) => <tr key={lab._id}>
          <td><span className="catalog-name"><span className="catalog-row-icon"><Building2 size={15} /></span><b>{lab.name}</b></span></td>
          <td><span className="ticket-id">{lab.code}</span></td>
          <td>{lab.building || '—'}</td>
          <td><span className={`account-state ${lab.active ? 'account-state-active' : 'account-state-inactive'}`}><i />{lab.active ? 'Active' : 'Inactive'}</span></td>
          <td className="account-action-cell"><div className="account-action-buttons"><button className="button button-secondary button-small" onClick={() => { setEditingLab(lab); setLabModalOpen(true) }}><Pencil size={13} /> Edit</button><button className="button button-small button-danger-ghost" onClick={() => removeLab(lab)}><Trash2 size={13} /> Delete</button></div></td>
        </tr>)}
      </tbody></table></div> : <EmptyState icon={Building2} title="No laboratories yet" text="Add a laboratory before registering its equipment." />}
    </section>
    {labModalOpen && <LabModal lab={editingLab} onClose={() => setLabModalOpen(false)} onSaved={async (saved) => { setLabModalOpen(false); setEditingLab(null); notify(`Laboratory ${editingLab ? 'updated' : 'added'}: ${saved.name}.`); await reload() }} />}
  </div>
}

function ManageInventoryPage({ search, notify }) {
  const [labs, setLabs] = useState([])
  const [equipment, setEquipment] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [labModalOpen, setLabModalOpen] = useState(false)
  const [equipmentModalOpen, setEquipmentModalOpen] = useState(false)
  const [csvModalOpen, setCsvModalOpen] = useState(false)
  const [editingLab, setEditingLab] = useState(null)
  const [editingEquipment, setEditingEquipment] = useState(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [labResponse, equipmentResponse] = await Promise.all([
        api.get('/api/labs/manage'),
        api.get('/api/equipment', { params: { limit: 200 } }),
      ])
      setLabs(labResponse.data.data.items)
      setEquipment(equipmentResponse.data.data.items)
    } catch (requestError) {
      setLabs([])
      setEquipment([])
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const listener = () => reload()
    window.addEventListener('labpulse:refresh', listener)
    Promise.resolve().then(reload)
    return () => window.removeEventListener('labpulse:refresh', listener)
  }, [reload])

  const query = search.trim().toLowerCase()
  const visibleLabs = labs.filter((lab) => `${lab.name} ${lab.code} ${lab.building || ''}`.toLowerCase().includes(query))
  const visibleEquipment = equipment.filter((item) => `${item.name} ${item.assetTag} ${item.type || ''} ${item.lab?.name || ''}`.toLowerCase().includes(query))
  const activeLabs = labs.filter((lab) => lab.active).length
  const availableEquipment = equipment.filter((item) => item.status === 'AVAILABLE').length
  const attentionEquipment = equipment.length - availableEquipment

  function editLab(lab = null) {
    setEditingLab(lab)
    setLabModalOpen(true)
  }

  function editEquipment(item = null) {
    setEditingEquipment(item)
    setEquipmentModalOpen(true)
  }

  async function afterSave(type, action, saved) {
    setLabModalOpen(false)
    setEquipmentModalOpen(false)
    setEditingLab(null)
    setEditingEquipment(null)
    notify(`${type} ${action === 'create' ? 'added' : 'updated'}: ${saved.name}.`)
    await reload()
  }

  async function deleteLab(lab) {
    if (!window.confirm(`Delete laboratory "${lab.name}" (${lab.code})?`)) return
    setError('')
    try {
      await api.delete(`/api/labs/${lab._id}`)
      notify(`Laboratory deleted: ${lab.name}.`)
      await reload()
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    }
  }

  async function deleteEquipment(item) {
    if (!window.confirm(`Delete equipment "${item.name}" (${item.assetTag})?`)) return
    setError('')
    try {
      await api.delete(`/api/equipment/${item._id}`)
      notify(`Equipment deleted: ${item.name}.`)
      await reload()
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    }
  }

  return <div className="page-content">
    <PageHeading eyebrow="ADMINISTRATION" title="Labs & inventory" description="Keep laboratory locations and equipment records accurate across campus." action={<div className="catalog-heading-actions"><button className="button button-secondary" onClick={() => editLab()}><Building2 size={16} /> Add lab</button><button className="button button-secondary" disabled={!activeLabs} onClick={() => setCsvModalOpen(true)}><FileSpreadsheet size={16} /> Import CSV</button><button className="button button-primary" disabled={!activeLabs} onClick={() => editEquipment()}><PackagePlus size={16} /> Add equipment</button></div>} />
    {error && <ConnectionNotice message={error} onRetry={reload} />}
    {!activeLabs && !loading && <div className="connection-notice"><span><Building2 size={16} /></span><div><b>No active labs are available.</b><p>Add or reactivate a lab before assigning equipment or reporting faults.</p></div><button className="text-button" onClick={() => editLab()}>Add a lab</button></div>}
    <section className="catalog-summary" aria-label="Inventory summary">
      <article className="catalog-stat"><span className="catalog-stat-icon catalog-labs"><Building2 size={17} /></span><span><b>{loading ? '—' : labs.length}</b><small>{activeLabs} active labs</small></span></article>
      <article className="catalog-stat"><span className="catalog-stat-icon catalog-equipment"><Cpu size={17} /></span><span><b>{loading ? '—' : equipment.length}</b><small>Registered assets</small></span></article>
      <article className="catalog-stat"><span className="catalog-stat-icon catalog-ready"><CheckCircle2 size={17} /></span><span><b>{loading ? '—' : availableEquipment}</b><small>Ready for use</small></span></article>
      <article className="catalog-stat"><span className="catalog-stat-icon catalog-attention"><Wrench size={17} /></span><span><b>{loading ? '—' : attentionEquipment}</b><small>In repair or verification</small></span></article>
    </section>
    <section className="panel listing-panel catalog-panel">
      <div className="catalog-section-heading"><div><span className="catalog-section-icon"><Building2 size={17} /></span><div><h2>Laboratories</h2><p>{labs.length} locations · inactive labs stay in ticket history</p></div></div><button className="button button-secondary button-small" onClick={() => editLab()}><Plus size={14} /> Add lab</button></div>
      {loading ? <div className="table-loading"><span /><span /><span /></div> : visibleLabs.length ? <div className="table-scroll"><table className="data-table catalog-table"><thead><tr><th>LABORATORY</th><th>CODE</th><th>BUILDING</th><th>STATUS</th><th><span className="sr-only">Lab actions</span></th></tr></thead><tbody>
        {visibleLabs.map((lab) => <tr key={lab._id}>
          <td><span className="catalog-name"><span className="catalog-row-icon"><Building2 size={15} /></span><b>{lab.name}</b></span></td>
          <td><span className="ticket-id">{lab.code}</span></td>
          <td>{lab.building || '—'}</td>
          <td><span className={`account-state ${lab.active ? 'account-state-active' : 'account-state-inactive'}`}><i />{lab.active ? 'Active' : 'Inactive'}</span></td>
          <td className="account-action-cell"><div className="account-action-buttons"><button className="button button-secondary button-small" onClick={() => editLab(lab)}><Pencil size={13} /> Edit</button><button className="button button-small button-danger-ghost" onClick={() => deleteLab(lab)}><Trash2 size={13} /> Delete</button></div></td>
        </tr>)}
      </tbody></table></div> : <EmptyState icon={Building2} title={labs.length ? 'No labs match your search' : 'No laboratories yet'} text={labs.length ? 'Try another name, code, or building.' : 'Add a laboratory before registering its equipment.'} action={!labs.length && <button className="text-button" onClick={() => editLab()}>Add the first lab <ArrowRight size={14} /></button>} />}
    </section>
    <section className="panel listing-panel catalog-panel">
      <div className="catalog-section-heading"><div><span className="catalog-section-icon catalog-device-icon"><Cpu size={17} /></span><div><h2>Equipment register</h2><p>Asset status is controlled by the report, repair, and verification workflow.</p></div></div><button className="button button-secondary button-small" disabled={!activeLabs} onClick={() => editEquipment()}><Plus size={14} /> Add equipment</button></div>
      {loading ? <div className="table-loading"><span /><span /><span /></div> : visibleEquipment.length ? <div className="table-scroll"><table className="data-table catalog-equipment-table"><thead><tr><th>EQUIPMENT</th><th>ASSET TAG</th><th>LAB</th><th>TYPE</th><th>STATUS</th><th><span className="sr-only">Equipment actions</span></th></tr></thead><tbody>
        {visibleEquipment.map((item) => <tr key={item._id}>
          <td><span className="equipment-cell"><span className="table-icon"><Cpu size={15} /></span><b>{item.name}</b></span></td>
          <td className="ticket-id">{item.assetTag}</td>
          <td>{item.lab?.name || '—'}</td>
          <td>{item.type || 'Computer'}</td>
          <td><StatusBadge status={item.status} /></td>
          <td className="account-action-cell"><div className="account-action-buttons"><button className="button button-secondary button-small" onClick={() => editEquipment(item)}><Pencil size={13} /> Edit</button><button className="button button-small button-danger-ghost" onClick={() => deleteEquipment(item)}><Trash2 size={13} /> Delete</button></div></td>
        </tr>)}
      </tbody></table></div> : <EmptyState icon={Boxes} title={equipment.length ? 'No equipment matches your search' : 'No equipment registered'} text={equipment.length ? 'Try another asset name, tag, type, or lab.' : 'Register an asset to start tracking its availability.'} action={!equipment.length && activeLabs > 0 && <button className="text-button" onClick={() => editEquipment()}>Add the first asset <ArrowRight size={14} /></button>} />}
      <div className="table-footer"><span>Showing {visibleEquipment.length} of {equipment.length} assets across {activeLabs} active labs</span><button className="text-button" onClick={reload}>Refresh inventory <ArrowRight size={14} /></button></div>
    </section>
    {labModalOpen && <LabModal lab={editingLab} onClose={() => setLabModalOpen(false)} onSaved={(saved) => afterSave('Laboratory', editingLab ? 'edit' : 'create', saved)} />}
    {equipmentModalOpen && <EquipmentModal equipment={editingEquipment} labs={labs} onClose={() => setEquipmentModalOpen(false)} onSaved={(saved) => afterSave('Equipment', editingEquipment ? 'edit' : 'create', saved)} />}
    {csvModalOpen && <CsvImportModal onClose={() => setCsvModalOpen(false)} onImported={async (result) => { notify(`Imported ${result.imported} equipment items.`); await reload() }} />}
  </div>
}

function LabModal({ lab, onClose, onSaved }) {
  const [form, setForm] = useState({ name: lab?.name || '', code: lab?.code || '', building: lab?.building || '', active: lab?.active ?? true })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const payload = { name: form.name, code: form.code, ...(form.building.trim() ? { building: form.building.trim() } : {}) }
    if (lab) payload.active = form.active
    try {
      const { data } = lab
        ? await api.patch(`/api/labs/${lab._id}`, payload)
        : await api.post('/api/labs', payload)
      await onSaved(data.data)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return <CatalogModal title={lab ? 'Edit laboratory' : 'Add laboratory'} description="Keep the location name and code consistent for campus records." icon={Building2} onClose={onClose} busy={busy}>
    <form className="report-form" onSubmit={submit}>
      <label>Laboratory name<input autoFocus autoComplete="off" maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required minLength={2} /></label>
      <label>Lab code<input autoComplete="off" maxLength={20} value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })} required minLength={2} /></label>
      <label><span>Building <small className="field-optional">Optional</small></span><input autoComplete="off" maxLength={100} value={form.building} onChange={(event) => setForm({ ...form, building: event.target.value })} /></label>
      {lab && <label className="catalog-checkbox"><input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })} /><span><b>Active laboratory</b><small>Inactive labs are hidden from new reports; existing records remain available.</small></span></label>}
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy}>{busy ? 'Saving…' : lab ? 'Save changes' : 'Add laboratory'} <ArrowRight size={16} /></button></div>
    </form>
  </CatalogModal>
}

function EquipmentModal({ equipment, labs, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: equipment?.name || '',
    assetTag: equipment?.assetTag || '',
    type: equipment?.type || '',
    labId: equipment?.lab?._id || equipment?.lab || '',
    notes: equipment?.notes || '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const activeLabs = labs.filter((lab) => lab.active)

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const payload = {
      name: form.name,
      assetTag: form.assetTag,
      ...(form.type.trim() ? { type: form.type.trim() } : {}),
      labId: form.labId,
    }
    if (equipment) payload.notes = form.notes
    if (equipment && form.labId === (equipment.lab?._id || equipment.lab)) delete payload.labId
    try {
      const { data } = equipment
        ? await api.patch(`/api/equipment/${equipment._id}`, payload)
        : await api.post('/api/equipment', payload)
      await onSaved(data.data)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return <CatalogModal title={equipment ? 'Edit equipment' : 'Add equipment'} description="Update asset details without changing its workflow-managed status." icon={Cpu} onClose={onClose} busy={busy}>
    <form className="report-form" onSubmit={submit}>
      <label>Equipment name<input autoFocus maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required minLength={2} /></label>
      <label>Asset tag<input maxLength={40} value={form.assetTag} onChange={(event) => setForm({ ...form, assetTag: event.target.value.toUpperCase() })} required minLength={2} /></label>
      <label><span>Type <small className="field-optional">Optional</small></span><input maxLength={80} placeholder="e.g. Desktop computer" value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })} /></label>
      <label>Laboratory<select value={form.labId} onChange={(event) => setForm({ ...form, labId: event.target.value })} required><option value="">Select a lab</option>{labs.map((lab) => <option value={lab._id} key={lab._id} disabled={!lab.active && lab._id !== (equipment?.lab?._id || equipment?.lab)}>{lab.name}{lab.active ? '' : ' · Inactive'}</option>)}</select></label>
      {equipment && <label><span>Notes <small className="field-optional">Optional</small></span><textarea rows="3" maxLength={500} value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} /></label>}
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy || !activeLabs.length}>{busy ? 'Saving…' : equipment ? 'Save changes' : 'Add equipment'} <ArrowRight size={16} /></button></div>
    </form>
  </CatalogModal>
}

function CatalogModal({ title, description, icon: Icon, onClose, busy, children }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose() }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="catalog-modal-title">
    <div className="modal-heading"><div><span className="modal-icon"><Icon size={18} /></span><div><h2 id="catalog-modal-title">{title}</h2><p>{description}</p></div></div><button className="icon-button" aria-label="Close dialog" disabled={busy} onClick={onClose}><X size={19} /></button></div>
    {children}
  </section></div>
}

function CategoriesPage({ search, notify }) {
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [actionId, setActionId] = useState('')
  const [showCreate, setShowCreate] = useState(false)

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/api/fault-categories/manage')
      setCategories(data.data.items)
    } catch (requestError) {
      setCategories([])
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const listener = () => reload()
    window.addEventListener('labpulse:refresh', listener)
    Promise.resolve().then(reload)
    return () => window.removeEventListener('labpulse:refresh', listener)
  }, [reload])

  const visibleCategories = categories.filter((category) => {
    const matchesSearch = category.name.toLowerCase().includes(search.toLowerCase())
    return matchesSearch && (statusFilter === 'ALL' || (statusFilter === 'ACTIVE' ? category.active : !category.active))
  })

  async function toggleActive(category) {
    const active = !category.active
    const action = active ? 'Reactivate' : 'Deactivate'
    if (!window.confirm(`${action} the "${category.name}" category? Existing tickets will keep their category.`)) return

    setActionId(category._id)
    setError('')
    try {
      const { data } = await api.patch(`/api/fault-categories/${category._id}/active`, { active })
      setCategories((current) => current.map((item) => item._id === category._id ? data.data : item))
      notify(active ? 'Fault category reactivated.' : 'Fault category deactivated.')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setActionId('')
    }
  }

  async function deleteCategory(category) {
    if (!window.confirm(`Delete fault category "${category.name}"?`)) return
    setActionId(category._id)
    setError('')
    try {
      await api.delete(`/api/fault-categories/${category._id}`)
      setCategories((current) => current.filter((item) => item._id !== category._id))
      notify(`Fault category deleted: ${category.name}.`)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setActionId('')
    }
  }

  const activeCount = categories.filter((category) => category.active).length
  const inactiveCount = categories.length - activeCount

  return <div className="page-content">
    <PageHeading eyebrow="ADMINISTRATION" title="Fault categories" description="Keep report options clear while preserving the category recorded on past tickets." action={<button className="button button-primary" onClick={() => setShowCreate(true)}><Plus size={16} /> Add category</button>} />
    {error && <ConnectionNotice message={error} onRetry={reload} />}
    <section className="access-summary" aria-label="Category summary">
      <article className="access-stat"><span className="access-stat-icon access-total"><Tags size={17} /></span><span><b>{loading ? '—' : categories.length}</b><small>Total categories</small></span></article>
      <article className="access-stat"><span className="access-stat-icon access-active"><CheckCircle2 size={17} /></span><span><b>{loading ? '—' : activeCount}</b><small>Active for new reports</small></span></article>
      <article className="access-stat"><span className="access-stat-icon access-inactive"><X size={17} /></span><span><b>{loading ? '—' : inactiveCount}</b><small>Inactive, retained in history</small></span></article>
    </section>
    <section className="panel listing-panel">
      <div className="access-toolbar">
        <div><h2>Category directory</h2><p>Deactivate outdated options instead of deleting ticket history.</p></div>
        <label><span className="sr-only">Filter categories by status</span><select className="category-status-filter" aria-label="Filter categories by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="ALL">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></label>
      </div>
      {loading ? <div className="table-loading" aria-label="Loading fault categories"><span /><span /><span /></div> : visibleCategories.length ? <div className="table-scroll"><table className="data-table category-table"><thead><tr><th>CATEGORY</th><th>STATUS</th><th>ADDED</th><th><span className="sr-only">Category actions</span></th></tr></thead><tbody>
        {visibleCategories.map((category) => <tr key={category._id}>
          <td><span className="catalog-name"><span className="catalog-row-icon"><Tags size={15} /></span><b>{category.name}</b></span></td>
          <td><span className={`account-state ${category.active ? 'account-state-active' : 'account-state-inactive'}`}><i />{category.active ? 'Active' : 'Inactive'}</span></td>
          <td>{formatDate(category.createdAt)}</td>
          <td className="account-action-cell"><div className="account-action-buttons"><button className={`button button-small ${category.active ? 'button-secondary' : 'button-primary'}`} disabled={actionId === category._id} onClick={() => toggleActive(category)}>{actionId === category._id ? 'Saving…' : category.active ? 'Deactivate' : 'Reactivate'}</button><button className="button button-small button-danger-ghost" disabled={actionId === category._id} onClick={() => deleteCategory(category)}><Trash2 size={13} /> Delete</button></div></td>
        </tr>)}
      </tbody></table></div> : <EmptyState icon={Tags} title={categories.length ? 'No categories match these filters' : 'No fault categories yet'} text={categories.length ? 'Try another category name or status.' : 'Add a category so reports can be classified consistently.'} action={!categories.length && <button className="text-button" onClick={() => setShowCreate(true)}>Add the first category <ArrowRight size={14} /></button>} />}
      <div className="table-footer"><span>Showing {visibleCategories.length} of {categories.length} categories</span><button className="text-button" onClick={reload}>Refresh categories <ArrowRight size={14} /></button></div>
    </section>
    {showCreate && <CategoryModal onClose={() => setShowCreate(false)} onSaved={async (category) => {
      setShowCreate(false)
      notify(`Fault category added: ${category.name}.`)
      await reload()
    }} />}
  </div>
}

function CategoryModal({ onClose, onSaved }) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post('/api/fault-categories', { name })
      await onSaved(data.data)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return <CatalogModal title="Add fault category" description="New reports can use this label immediately." icon={Tags} onClose={onClose} busy={busy}>
    <form className="report-form" onSubmit={submit}>
      <label>Category name<input autoFocus maxLength={80} minLength={2} value={name} onChange={(event) => setName(event.target.value)} required /></label>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy}>{busy ? 'Adding…' : 'Add category'} <ArrowRight size={16} /></button></div>
    </form>
  </CatalogModal>
}

function ProfilePage({ user, onUpdated, notify }) {
  const [profile, setProfile] = useState(user)
  const [name, setName] = useState(user.name || '')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [changingPassword, setChangingPassword] = useState(false)
  const [passwordError, setPasswordError] = useState('')

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/api/auth/me')
      setProfile(data.data)
      setName(data.data.name || '')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { Promise.resolve().then(reload) }, [reload])

  async function submit(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const { data } = await api.patch('/api/auth/profile', { name: name.trim() })
      setProfile(data.data)
      setName(data.data.name)
      onUpdated(data.data)
      notify('Your profile was updated.')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  async function changePassword(event) {
    event.preventDefault()
    setPasswordError('')
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError('New password and confirmation must match.')
      return
    }
    setChangingPassword(true)
    try {
      await api.patch('/api/auth/password', passwordForm)
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
      notify('Your password was changed.')
    } catch (requestError) {
      setPasswordError(getErrorMessage(requestError))
    } finally {
      setChangingPassword(false)
    }
  }

  const initial = firstName(profile.name || profile.email).charAt(0).toUpperCase()
  return <div className="page-content">
    <PageHeading eyebrow="ACCOUNT" title="My profile" description="Keep your campus identity current. Your role and email are managed by an administrator." />
    {error && <ConnectionNotice message={error} onRetry={reload} />}
    <div className="profile-grid">
      <section className="panel profile-card">
        <div className="profile-identity"><span className="profile-avatar-large">{initial}</span><div><h2>{profile.name || 'Campus user'}</h2><span className={`role-badge role-${(profile.role || '').toLowerCase()}`}>{prettyRole(profile.role)}</span></div></div>
        <form className="report-form profile-form" onSubmit={submit}>
          <label htmlFor="profile-name">Display name<input id="profile-name" autoComplete="name" maxLength={100} minLength={2} value={name} onChange={(event) => setName(event.target.value)} required /></label>
          <p className="profile-form-hint">This name appears in ticket history and handoff records.</p>
          <button className="button button-primary" disabled={saving || loading || !name.trim() || name.trim() === profile.name}>{saving ? 'Saving…' : 'Save profile'}</button>
        </form>
      </section>
      <section className="panel profile-details">
        <div className="panel-heading"><div><h2>Account details</h2><p>Managed access information</p></div><ShieldCheck size={17} /></div>
        <dl className="profile-details-list">
          <div><dt>Campus email</dt><dd>{profile.email || '—'}</dd><small>Contact an administrator to change your email.</small></div>
          <div><dt>Workspace role</dt><dd>{prettyRole(profile.role)}</dd><small>Access is based on your assigned role.</small></div>
          <div><dt>Member since</dt><dd>{profile.createdAt ? formatDate(profile.createdAt) : '—'}</dd><small>Your account creation date.</small></div>
          <div><dt>Account status</dt><dd><span className={`account-state ${profile.active === false ? 'account-state-inactive' : 'account-state-active'}`}><i />{profile.active === false ? 'Inactive' : 'Active'}</span></dd><small>Inactive accounts cannot sign in.</small></div>
        </dl>
        {loading && <div className="profile-loading" role="status">Refreshing account details…</div>}
      </section>
      <section className="panel password-card">
        <div className="panel-heading"><div><h2>Change password</h2><p>Use at least 12 characters</p></div><ShieldCheck size={17} /></div>
        <form className="report-form profile-password-form" onSubmit={changePassword}>
          <label htmlFor="current-password">Current password<input id="current-password" type="password" autoComplete="current-password" value={passwordForm.currentPassword} onChange={(event) => setPasswordForm({ ...passwordForm, currentPassword: event.target.value })} required minLength={8} maxLength={128} /></label>
          <label htmlFor="new-password">New password<input id="new-password" type="password" autoComplete="new-password" value={passwordForm.newPassword} onChange={(event) => setPasswordForm({ ...passwordForm, newPassword: event.target.value })} required minLength={12} maxLength={128} /></label>
          <label htmlFor="confirm-password">Confirm new password<input id="confirm-password" type="password" autoComplete="new-password" value={passwordForm.confirmPassword} onChange={(event) => setPasswordForm({ ...passwordForm, confirmPassword: event.target.value })} required minLength={12} maxLength={128} /></label>
          {passwordError && <div className="form-error" role="alert">{passwordError}</div>}
          <button className="button button-primary" disabled={changingPassword || !passwordForm.currentPassword || passwordForm.newPassword.length < 12 || passwordForm.confirmPassword.length < 12}>{changingPassword ? 'Changing…' : 'Change password'}</button>
        </form>
      </section>
    </div>
  </div>
}

function AuditLogPage({ search }) {
  const [entries, setEntries] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [actionFilter, setActionFilter] = useState('ALL')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const limit = 25
  const totalPages = Math.max(1, Math.ceil(total / limit))

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/api/audit-logs', {
        params: { page, limit, action: actionFilter === 'ALL' ? undefined : actionFilter },
      })
      setEntries(data.data.items)
      setTotal(data.data.total)
    } catch (requestError) {
      setEntries([])
      setTotal(0)
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [actionFilter, page])

  useEffect(() => {
    const listener = () => reload()
    window.addEventListener('labpulse:refresh', listener)
    Promise.resolve().then(reload)
    return () => window.removeEventListener('labpulse:refresh', listener)
  }, [reload])

  const visibleEntries = entries.filter((entry) => {
    const actor = entry.actor?.name || ''
    const ticket = entry.ticketId || entry.entityId || ''
    return `${auditActionLabel(entry.action)} ${actor} ${ticket}`.toLowerCase().includes(search.toLowerCase())
  })

  return <div className="page-content">
    <PageHeading eyebrow="ADMINISTRATION" title="Audit log" description="Review who changed ticket or inventory state and when." />
    {error && <ConnectionNotice message={error} onRetry={reload} />}
    <section className="panel listing-panel">
      <div className="access-toolbar">
        <div><h2>Recent activity</h2><p>{loading ? 'Loading recorded events…' : `${total.toLocaleString()} recorded events`}</p></div>
        <div className="access-filters">
          <label><span className="sr-only">Filter audit events</span><select className="category-status-filter" aria-label="Filter audit events" value={actionFilter} onChange={(event) => { setActionFilter(event.target.value); setPage(1) }}>
            <option value="ALL">All events</option>
            <option value="ISSUE_REPORTED">Fault reported</option>
            <option value="ISSUE_CLAIMED">Ticket claimed</option>
            <option value="REPAIR_STARTED">Repair started</option>
            <option value="REPAIR_SUBMITTED">Repair submitted</option>
            <option value="REPAIR_VERIFIED">Repair verified</option>
            <option value="REPAIR_RETURNED">Repair returned</option>
            <option value="ISSUE_DELETED">Ticket deleted</option>
            <option value="EQUIPMENT_IMPORTED">Equipment CSV imported</option>
            <option value="EQUIPMENT_CREATED">Equipment added</option>
            <option value="EQUIPMENT_DELETED">Equipment deleted</option>
            <option value="LAB_CREATED">Laboratory added</option>
            <option value="LAB_DELETED">Laboratory deleted</option>
            <option value="USER_REGISTERED">User registered</option>
            <option value="USER_DELETED">User deleted</option>
            <option value="SITE_CONTENT_UPDATED">Website updated</option>
          </select></label>
          <button className="button button-secondary button-small" onClick={reload}>Refresh</button>
        </div>
      </div>
      {loading ? <div className="table-loading" aria-label="Loading audit events"><span /><span /><span /></div> : visibleEntries.length ? <div className="table-scroll"><table className="data-table audit-table"><thead><tr><th>EVENT</th><th>ACTOR</th><th>RECORD</th><th>WHEN</th></tr></thead><tbody>
        {visibleEntries.map((entry) => <tr key={entry._id}>
          <td><span className="audit-event"><span className="audit-event-icon"><ClipboardList size={14} /></span><b>{auditActionLabel(entry.action)}</b></span></td>
          <td><span className="account-cell"><span className="account-avatar">{(entry.actor?.name || 'U').trim().charAt(0).toUpperCase()}</span><span><b>{entry.actor?.name || 'Former account'}</b><small>{entry.actor?.role ? prettyRole(entry.actor.role) : 'User'}</small></span></span></td>
          <td>{entry.ticketId ? <Link className="ticket-id ticket-id-link" to={`/issues/${entry.entityId}`}>{entry.ticketId}</Link> : <span className="muted-dash">{entry.entityType || 'Record'}</span>}</td>
          <td><time dateTime={entry.createdAt}>{formatDateTime(entry.createdAt)}</time></td>
        </tr>)}
      </tbody></table></div> : <EmptyState icon={ClipboardList} title={search ? 'No matching activity' : 'No audit events yet'} text={search ? 'Try another search term.' : 'Ticket and catalog actions will appear here as work is recorded.'} />}
      <div className="table-footer"><span>Showing {visibleEntries.length} of {total.toLocaleString()} events</span><div className="audit-pagination"><button className="text-button" disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)}>Previous</button><span>Page {page} of {totalPages}</span><button className="text-button" disabled={page >= totalPages || loading} onClick={() => setPage((current) => current + 1)}>Next</button></div></div>
    </section>
  </div>
}

function UsersPage({ user, search, notify }) {
  const [accounts, setAccounts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [roleFilter, setRoleFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [actionId, setActionId] = useState('')
  const [showCreate, setShowCreate] = useState(false)
  const [resetAccount, setResetAccount] = useState(null)
  const [editAccount, setEditAccount] = useState(null)

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/api/users')
      setAccounts(data.data.items)
    } catch (requestError) {
      setAccounts([])
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const listener = () => reload()
    window.addEventListener('labpulse:refresh', listener)
    Promise.resolve().then(reload)
    return () => window.removeEventListener('labpulse:refresh', listener)
  }, [reload])

  const visibleAccounts = accounts.filter((account) => {
    const matchesSearch = `${account.name} ${account.email} ${account.role}`.toLowerCase().includes(search.toLowerCase())
    return matchesSearch
      && (roleFilter === 'ALL' || account.role === roleFilter)
      && (statusFilter === 'ALL' || (statusFilter === 'ACTIVE' ? account.active : !account.active))
  })

  async function toggleActive(account) {
    if (account._id === user.id) return
    const active = !account.active
    const action = active ? 'Reactivate' : 'Deactivate'
    if (!window.confirm(`${action} ${account.name}'s account?`)) return

    setActionId(account._id)
    setError('')
    try {
      const { data } = await api.patch(`/api/users/${account._id}/active`, { active })
      setAccounts((current) => current.map((item) => item._id === account._id ? data.data : item))
      notify(active ? 'Account reactivated.' : 'Account deactivated.')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setActionId('')
    }
  }

  async function deleteAccount(account) {
    if (account._id === user.id) return
    if (!window.confirm(`Delete ${account.name}'s account permanently?`)) return
    setActionId(account._id)
    setError('')
    try {
      await api.delete(`/api/users/${account._id}`)
      setAccounts((current) => current.filter((item) => item._id !== account._id))
      notify(`${account.name}'s account was deleted.`)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setActionId('')
    }
  }

  const activeCount = accounts.filter((account) => account.active).length
  const inactiveCount = accounts.length - activeCount
  const adminCount = accounts.filter((account) => account.role === 'ADMIN' && account.active).length

  return <div className="page-content">
    <PageHeading eyebrow="ADMINISTRATION" title="People & access" description="Manage campus accounts and the roles behind every repair handoff." action={<button className="button button-primary" onClick={() => setShowCreate(true)}><UserPlus size={16} /> Add account</button>} />
    {error && <ConnectionNotice message={error} onRetry={reload} />}
    <section className="access-summary" aria-label="Account summary">
      <article className="access-stat"><span className="access-stat-icon access-total"><Users size={17} /></span><span><b>{loading ? '—' : accounts.length}</b><small>Total accounts</small></span></article>
      <article className="access-stat"><span className="access-stat-icon access-active"><UserCheck size={17} /></span><span><b>{loading ? '—' : activeCount}</b><small>Active</small></span></article>
      <article className="access-stat"><span className="access-stat-icon access-inactive"><UserX size={17} /></span><span><b>{loading ? '—' : inactiveCount}</b><small>Inactive</small></span></article>
      <article className="access-stat"><span className="access-stat-icon access-admin"><ShieldCheck size={17} /></span><span><b>{loading ? '—' : adminCount}</b><small>Active administrators</small></span></article>
    </section>
    <section className="panel listing-panel">
      <div className="access-toolbar">
        <div><h2>Account directory</h2><p>Passwords are never shown after account creation.</p></div>
        <div className="access-filters">
          <label><span className="sr-only">Filter by role</span><select aria-label="Filter by role" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}><option value="ALL">All roles</option><option value="STUDENT">Students</option><option value="TECHNICIAN">Technicians</option><option value="LAB_ASSISTANT">Lab assistants</option><option value="ADMIN">Administrators</option></select></label>
          <label><span className="sr-only">Filter by status</span><select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="ALL">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></label>
        </div>
      </div>
      {loading ? <div className="table-loading" aria-label="Loading accounts"><span /><span /><span /><span /></div> : visibleAccounts.length ? <div className="table-scroll"><table className="data-table account-table"><thead><tr><th>ACCOUNT</th><th>ROLE</th><th>STATUS</th><th>ADDED</th><th><span className="sr-only">Account actions</span></th></tr></thead><tbody>
        {visibleAccounts.map((account) => {
          const isSelf = account._id === user.id
          return <tr key={account._id}>
            <td><span className="account-cell"><span className="account-avatar">{firstName(account.name).charAt(0).toUpperCase()}</span><span><b>{account.name}{isSelf && <small className="account-you">You</small>}</b><small>{account.email}</small></span></span></td>
            <td><span className={`role-badge role-${account.role.toLowerCase()}`}>{prettyRole(account.role)}</span></td>
            <td><span className={`account-state ${account.active ? 'account-state-active' : 'account-state-inactive'}`}><i />{account.active ? 'Active' : 'Inactive'}</span></td>
            <td>{formatDate(account.createdAt)}</td>
            <td className="account-action-cell">{isSelf ? <span className="account-you-label">Your account</span> : <div className="account-action-buttons"><button className="button button-secondary button-small" onClick={() => setEditAccount(account)}><Pencil size={13} /> Edit</button><button className="button button-secondary button-small" onClick={() => setResetAccount(account)}>Reset password</button><button className={`button button-small ${account.active ? 'button-secondary' : 'button-primary'}`} disabled={actionId === account._id} onClick={() => toggleActive(account)}>{actionId === account._id ? 'Saving…' : account.active ? 'Deactivate' : 'Reactivate'}</button><button className="button button-small button-danger-ghost" disabled={actionId === account._id} onClick={() => deleteAccount(account)}><Trash2 size={13} /> Delete</button></div>}</td>
          </tr>
        })}
      </tbody></table></div> : <EmptyState icon={Users} title={accounts.length ? 'No accounts match these filters' : 'No accounts yet'} text={accounts.length ? 'Try another role, status, or search term.' : 'Add a campus account to give someone access to LabPulse.'} action={!accounts.length && <button className="text-button" onClick={() => setShowCreate(true)}>Add the first account <ArrowRight size={14} /></button>} />}
      <div className="table-footer"><span>Showing {visibleAccounts.length} of {accounts.length} {accounts.length === 1 ? 'account' : 'accounts'}</span><button className="text-button" onClick={reload}>Refresh directory <ArrowRight size={14} /></button></div>
    </section>
    {showCreate && <CreateUserModal onClose={() => setShowCreate(false)} onCreated={async (account) => {
      setShowCreate(false)
      notify(`${account.name}’s account was created.`)
      await reload()
    }} />}
    {resetAccount && <ResetPasswordModal account={resetAccount} onClose={() => setResetAccount(null)} onReset={(account) => {
      setResetAccount(null)
      notify(`${account.name}'s temporary password was set.`)
    }} />}
    {editAccount && <EditUserModal account={editAccount} onClose={() => setEditAccount(null)} onSaved={async (account) => {
      setEditAccount(null)
      notify(`${account.name}'s account was updated.`)
      await reload()
    }} />}
  </div>
}

function ResetPasswordModal({ account, onClose, onReset }) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (password !== confirmation) {
      setError('Temporary password and confirmation must match.')
      return
    }
    setBusy(true)
    try {
      await api.patch(`/api/users/${account._id}/password`, { password })
      onReset(account)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose() }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="reset-password-title">
    <div className="modal-heading"><div><span className="modal-icon"><ShieldCheck size={18} /></span><div><h2 id="reset-password-title">Reset password</h2><p>Set a temporary password for {account.name}.</p></div></div><button className="icon-button" aria-label="Close dialog" disabled={busy} onClick={onClose}><X size={19} /></button></div>
    <form className="report-form" onSubmit={submit}>
      <label htmlFor="reset-temporary-password">Temporary password</label>
      <input id="reset-temporary-password" type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={12} maxLength={128} />
      <label htmlFor="reset-confirm-password">Confirm temporary password</label>
      <input id="reset-confirm-password" type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required minLength={12} maxLength={128} />
      <small className="field-hint">At least 12 characters. Share it through a secure channel.</small>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy || password.length < 12 || confirmation.length < 12}>{busy ? 'Resetting…' : 'Reset password'}</button></div>
    </form>
  </section></div>
}

function EditUserModal({ account, onClose, onSaved }) {
  const [form, setForm] = useState({ name: account.name, email: account.email, role: account.role })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { data } = await api.patch(`/api/users/${account._id}`, form)
      await onSaved(data.data)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose() }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="edit-user-title">
    <div className="modal-heading"><div><span className="modal-icon"><Pencil size={18} /></span><div><h2 id="edit-user-title">Edit campus account</h2><p>Update identity and access details.</p></div></div><button className="icon-button" aria-label="Close dialog" disabled={busy} onClick={onClose}><X size={19} /></button></div>
    <form className="report-form" onSubmit={submit}>
      <label htmlFor="edit-user-name">Full name</label>
      <input id="edit-user-name" autoComplete="name" maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required minLength={2} />
      <label htmlFor="edit-user-email">Campus email</label>
      <input id="edit-user-email" type="email" autoComplete="email" maxLength={254} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
      <label htmlFor="edit-user-role">Role</label>
      <select id="edit-user-role" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}><option value="STUDENT">Student</option><option value="TECHNICIAN">Technician</option><option value="LAB_ASSISTANT">Lab assistant</option><option value="ADMIN">Administrator</option></select>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy}>{busy ? 'Saving…' : 'Save account'}</button></div>
    </form>
  </section></div>
}

function CreateUserModal({ onClose, onCreated }) {
  const [form, setForm] = useState({ name: '', email: '', role: 'STUDENT', password: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post('/api/users', form)
      await onCreated(data.data)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose() }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="create-user-title">
    <div className="modal-heading"><div><span className="modal-icon"><UserPlus size={18} /></span><div><h2 id="create-user-title">Add campus account</h2><p>Choose the role that matches their responsibilities.</p></div></div><button className="icon-button" aria-label="Close dialog" disabled={busy} onClick={onClose}><X size={19} /></button></div>
    <form className="report-form" onSubmit={submit}>
      <label>Full name<input autoComplete="name" maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required minLength={2} /></label>
      <label>Campus email<input type="email" autoComplete="email" maxLength={254} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required /></label>
      <label>Role<select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}><option value="STUDENT">Student</option><option value="TECHNICIAN">Technician</option><option value="LAB_ASSISTANT">Lab assistant</option><option value="ADMIN">Administrator</option></select></label>
      <label htmlFor="temporary-password">Temporary password</label>
      <input id="temporary-password" type="password" autoComplete="new-password" aria-describedby="temporary-password-hint" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} required minLength={12} maxLength={128} />
      <small id="temporary-password-hint" className="field-hint">At least 12 characters. Share it through a secure channel.</small>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="modal-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy}>{busy ? 'Creating…' : 'Create account'} <ArrowRight size={16} /></button></div>
    </form>
  </section></div>
}

function VerificationPage({ notify, search }) {
  const [issues, setIssues] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [rejectIssue, setRejectIssue] = useState(null)
  const visibleIssues = issues.filter((issue) => `${issue.ticketId} ${issue.equipment?.name} ${issue.lab?.name}`.toLowerCase().includes(search.toLowerCase()))
  const [history, setHistory] = useState([])
  const [historyTotal, setHistoryTotal] = useState(0)
  const [historyPage, setHistoryPage] = useState(1)
  const [historyOutcome, setHistoryOutcome] = useState('ALL')
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState('')
  const historyLimit = 10
  const historyPages = Math.max(1, Math.ceil(historyTotal / historyLimit))
  const visibleHistory = history.filter((record) => `${record.issue?.ticketId || ''} ${record.issue?.equipment?.name || ''} ${record.issue?.lab?.name || ''} ${record.verifier?.name || ''} ${record.reason || ''}`.toLowerCase().includes(search.toLowerCase()))

  const reload = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const { data } = await api.get('/api/issues', { params: { status: 'REPAIR_COMPLETED_PENDING_VERIFICATION', limit: 100 } })
      setIssues(data.data.items)
    } catch (requestError) { setIssues([]); setError(getErrorMessage(requestError)) }
    finally { setLoading(false) }
  }, [])
  const reloadHistory = useCallback(async () => {
    setHistoryLoading(true); setHistoryError('')
    try {
      const { data } = await api.get('/api/verification-history', {
        params: {
          page: historyPage,
          limit: historyLimit,
          outcome: historyOutcome === 'ALL' ? undefined : historyOutcome.toLowerCase(),
        },
      })
      setHistory(data.data.items)
      setHistoryTotal(data.data.total)
    } catch (requestError) {
      setHistory([])
      setHistoryTotal(0)
      setHistoryError(getErrorMessage(requestError))
    } finally { setHistoryLoading(false) }
  }, [historyOutcome, historyPage])

  useEffect(() => {
    let active = true
    const listener = () => { reload(); reloadHistory() }
    window.addEventListener('labpulse:refresh', listener)
    Promise.resolve().then(() => { if (active) { reload(); reloadHistory() } })
    return () => { active = false; window.removeEventListener('labpulse:refresh', listener) }
  }, [reload, reloadHistory])

  async function verify(issue, approved) {
    if (!approved) {
      setRejectIssue(issue)
      return
    }
    setBusy(issue._id)
    try {
      await api.post(`/api/issues/${issue._id}/verify`, { approved: true })
      await Promise.all([reload(), reloadHistory()])
      notify('Repair verified. Equipment is back in service.')
    } catch (requestError) { setError(getErrorMessage(requestError)) }
    finally { setBusy('') }
  }

  return <div className="page-content">
    <PageHeading eyebrow="INDEPENDENT CHECK" title="Repair verification" description="A second pair of eyes makes every repair trustworthy." />
    {error && <ConnectionNotice message={error} onRetry={reload} />}
    <div className="verification-callout"><span><ShieldCheck size={19} /></span><div><b>Verify independently</b><p>Only a lab assistant or administrator can approve a repair. The technician who performed it cannot verify their own work.</p></div></div>
    <div className="panel listing-panel"><div className="panel-heading listing-heading"><div><h2>Waiting for a check</h2><p>{issues.length} {issues.length === 1 ? 'repair' : 'repairs'} submitted for verification</p></div><button className="button button-secondary button-small" onClick={reload}>Refresh queue</button></div>
      {loading ? <div className="table-loading"><span /><span /><span /><span /></div> : visibleIssues.length ? <div className="verification-list">{visibleIssues.map((issue) => <article className="verification-card" key={issue._id}><div className="verification-main"><span className="verification-device"><Cpu size={20} /></span><div><div className="ticket-id"><Link className="ticket-id-link" to={`/issues/${issue._id}`}>{issue.ticketId}</Link> <PriorityBadge priority={issue.priority} /><span className="verification-time"><Clock3 size={13} /> {formatDate(issue.updatedAt)}</span></div><h3>{issue.equipment?.name || 'Equipment'} <span>·</span> {issue.lab?.name || 'Lab'}</h3><p><b>Diagnosis:</b> {issue.diagnosis || 'No diagnosis recorded.'}</p><p><b>Repair performed:</b> {issue.repairAction || 'No repair notes recorded.'}</p><small>Submitted by {issue.assignedTechnician?.name || 'assigned technician'}{issue.hasAttachment ? ' · Fault photo attached' : ''}</small></div></div><div className="verification-actions"><button className="button button-secondary button-small reject-button" disabled={busy === issue._id} onClick={() => verify(issue, false)}>Needs more work</button><button className="button button-primary button-small" disabled={busy === issue._id} onClick={() => verify(issue, true)}><Check size={15} /> Approve repair</button></div></article>)}</div> : <EmptyState icon={CheckCircle2} title={search ? 'No matching repairs' : 'Nothing waiting on verification'} text={search ? 'Try another search term.' : 'Repairs submitted by technicians will appear here for an independent check.'} />}</div>
    <div className="panel listing-panel verification-history-panel">
      <div className="access-toolbar"><div><h2>Verification history</h2><p>{historyLoading ? 'Loading past decisions…' : `${historyTotal.toLocaleString()} recorded decisions`}</p></div>
        <div className="access-filters">
          <label><span className="sr-only">Filter verification history</span><select className="category-status-filter" aria-label="Filter verification history" value={historyOutcome} onChange={(event) => { setHistoryOutcome(event.target.value); setHistoryPage(1) }}><option value="ALL">All decisions</option><option value="APPROVED">Approved</option><option value="RETURNED">Returned</option></select></label>
          <button className="button button-secondary button-small" onClick={reloadHistory}>Refresh history</button>
        </div>
      </div>
      {historyError && <div className="verification-history-error"><ConnectionNotice message={historyError} onRetry={reloadHistory} /></div>}
      {historyLoading ? <div className="table-loading" aria-label="Loading verification history"><span /><span /><span /></div> : visibleHistory.length ? <div className="verification-history-list">{visibleHistory.map((record) => <article className="verification-history-row" key={record._id}>
        <span className={`verification-result ${record.approved ? 'verification-approved' : 'verification-returned'}`}>{record.approved ? <CheckCircle2 size={16} /> : <Wrench size={16} />}</span>
        <div className="verification-history-main">
          <div className="verification-history-top"><div><b>{record.approved ? 'Repair approved' : 'Repair returned'}</b><span>{record.issue?.ticketId ? <Link className="ticket-id ticket-id-link" to={`/issues/${record.issue._id}`}>{record.issue.ticketId}</Link> : <span className="muted-dash">Ticket unavailable</span>}</span></div><time dateTime={record.verifiedAt}>{formatDateTime(record.verifiedAt)}</time></div>
          <p>{record.issue?.equipment?.name || 'Equipment'} · {record.issue?.lab?.name || 'Laboratory'} <span>·</span> Verified by {record.verifier?.name || 'campus team'}</p>
          {!record.approved && record.reason && <blockquote>{record.reason}</blockquote>}
        </div>
      </article>)}</div> : <EmptyState icon={Clock3} title={search ? 'No matching decisions' : 'No verification history yet'} text={search ? 'Try another search term.' : 'Completed verification decisions will be recorded here.'} />}
      <div className="table-footer"><span>Showing {visibleHistory.length} of {historyTotal.toLocaleString()} decisions</span><div className="audit-pagination"><button className="text-button" disabled={historyPage <= 1 || historyLoading} onClick={() => setHistoryPage((current) => current - 1)}>Previous</button><span>Page {historyPage} of {historyPages}</span><button className="text-button" disabled={historyPage >= historyPages || historyLoading} onClick={() => setHistoryPage((current) => current + 1)}>Next</button></div></div>
    </div>
    {rejectIssue && <RejectVerificationModal issue={rejectIssue} busy={busy === rejectIssue._id} onClose={() => setRejectIssue(null)} onSubmit={async (reason) => {
      setBusy(rejectIssue._id)
      try {
        await api.post(`/api/issues/${rejectIssue._id}/verify`, { approved: false, reason })
        setRejectIssue(null)
        await Promise.all([reload(), reloadHistory()])
        notify('Repair returned to the technician with your note.')
      } catch (requestError) { setError(getErrorMessage(requestError)) }
      finally { setBusy('') }
    }} />}
  </div>
}

function TechnicianHistoryPage({ user, search, notify }) {
  const [issues, setIssues] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [repairIssue, setRepairIssue] = useState(null)
  const limit = 25
  const totalPages = Math.max(1, Math.ceil(total / limit))

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/api/issues/my-work', {
        params: { page, limit, status: statusFilter === 'ALL' ? undefined : statusFilter },
      })
      setIssues(data.data.items)
      setTotal(data.data.total)
    } catch (requestError) {
      setIssues([])
      setTotal(0)
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [page, statusFilter])

  useEffect(() => {
    const listener = () => reload()
    window.addEventListener('labpulse:refresh', listener)
    Promise.resolve().then(reload)
    return () => window.removeEventListener('labpulse:refresh', listener)
  }, [reload])

  async function startRepair(issue) {
    setBusyId(issue._id)
    setError('')
    try {
      await api.post(`/api/issues/${issue._id}/start-repair`)
      await reload()
      if (notify) notify('Repair started.')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setBusyId('')
    }
  }

  const visibleIssues = issues.filter((issue) => `${issue.ticketId} ${issue.equipment?.name || ''} ${issue.lab?.name || ''} ${issue.category?.name || ''} ${issue.diagnosis || ''} ${issue.repairAction || ''}`.toLowerCase().includes(search.toLowerCase()))

  return <div className="page-content">
    <PageHeading eyebrow="TECHNICIAN WORKSPACE" title="My repair history" description={`Review tickets assigned to ${firstName(user.name)}, update repair progress, and revisit timelines.`} />
    {error && <ConnectionNotice message={error} onRetry={reload} />}
    <section className="panel listing-panel">
      <div className="access-toolbar"><div><h2>Assigned tickets</h2><p>{loading ? 'Loading your tickets…' : `${total.toLocaleString()} assigned tickets`}</p></div>
        <div className="access-filters">
          <label><span className="sr-only">Filter tickets by status</span><select className="category-status-filter" aria-label="Filter tickets by status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1) }}>
            <option value="ALL">All statuses</option>
            <option value="ACKNOWLEDGED">Claimed</option>
            <option value="UNDER_REPAIR">Under repair</option>
            <option value="REPAIR_COMPLETED_PENDING_VERIFICATION">Awaiting verification</option>
            <option value="VERIFIED">Verified</option>
          </select></label>
          <button className="button button-secondary button-small" onClick={reload}>Refresh</button>
        </div>
      </div>
      {loading ? <div className="table-loading" aria-label="Loading assigned tickets"><span /><span /><span /></div> : visibleIssues.length ? <div className="table-scroll"><table className="data-table technician-history-table"><thead><tr><th>TICKET</th><th>EQUIPMENT & LAB</th><th>PRIORITY</th><th>REPAIR NOTES</th><th>UPDATED</th><th>STATUS</th><th><span className="sr-only">Action</span></th></tr></thead><tbody>
        {visibleIssues.map((issue) => <tr key={issue._id}>
          <td><Link className="ticket-id ticket-id-link" to={`/issues/${issue._id}`}>{issue.ticketId}</Link><small className="table-sub">{issue.category?.name || 'Other'}</small></td>
          <td><b>{issue.equipment?.name || 'Equipment'}</b><small className="table-sub">{issue.lab?.name || 'Laboratory'} · {issue.equipment?.assetTag || '—'}</small></td>
          <td><PriorityBadge priority={issue.priority} /></td>
          <td className="technician-note-cell"><span><b>Diagnosis:</b> {issue.diagnosis || 'Not recorded yet'}</span><span><b>Action:</b> {issue.repairAction || 'Not recorded yet'}</span></td>
          <td>{formatDate(issue.updatedAt)}</td>
          <td><StatusBadge status={issue.status} /></td>
          <td className="action-cell">
            {issue.status === 'ACKNOWLEDGED' ? <button className="button button-secondary button-small" disabled={busyId === issue._id} onClick={() => startRepair(issue)}>Start repair</button>
              : issue.status === 'UNDER_REPAIR' ? <button className="button button-primary button-small" onClick={() => setRepairIssue(issue)}>Submit repair</button>
                : <Link className="text-button" to={`/issues/${issue._id}`}>Timeline <ArrowRight size={13} /></Link>}
          </td>
        </tr>)}
      </tbody></table></div> : <EmptyState icon={Wrench} title={search ? 'No matching assigned tickets' : 'No assigned tickets yet'} text={search ? 'Try another search term.' : 'Tickets you claim will be available here with their repair history.'} />}
      <div className="table-footer"><span>Showing {visibleIssues.length} of {total.toLocaleString()} tickets</span><div className="audit-pagination"><button className="text-button" disabled={page <= 1 || loading} onClick={() => setPage((current) => current - 1)}>Previous</button><span>Page {page} of {totalPages}</span><button className="text-button" disabled={page >= totalPages || loading} onClick={() => setPage((current) => current + 1)}>Next</button></div></div>
    </section>
    {repairIssue && <RepairModal issue={repairIssue} onClose={() => setRepairIssue(null)} onCreated={async () => { setRepairIssue(null); await reload(); if (notify) notify('Repair submitted for independent verification.') }} />}
  </div>
}

function ReportModal({ onClose, onCreated }) {
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="report-title">
        <div className="modal-heading">
          <div><span className="modal-icon"><Wrench size={18} /></span><div><h2 id="report-title">Report a fault</h2><p>We’ll get the right person on it.</p></div></div>
          <button className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={19} /></button>
        </div>
        <FaultReportForm onSubmitted={onCreated} onCancel={onClose} />
      </section>
    </div>
  )
}

function RepairModal({ issue, onClose, onCreated }) {
  const [diagnosis, setDiagnosis] = useState('')
  const [action, setAction] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api.post(`/api/issues/${issue._id}/submit-repair`, { diagnosis, action })
      await onCreated()
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose() }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="repair-title"><div className="modal-heading"><div><span className="modal-icon"><Wrench size={18} /></span><div><h2 id="repair-title">Submit repair notes</h2><p>{issue.ticketId} · {issue.equipment?.name || 'Equipment'}</p></div></div><button className="icon-button" aria-label="Close dialog" disabled={busy} onClick={onClose}><X size={19} /></button></div><form className="report-form" onSubmit={submit}>
    <label>Diagnosis<textarea rows="3" maxLength="1200" minLength="5" placeholder="What caused the fault?" value={diagnosis} onChange={(event) => setDiagnosis(event.target.value)} required /></label>
    <label>Repair performed<textarea rows="4" maxLength="1600" minLength="5" placeholder="Describe the steps you took to fix it…" value={action} onChange={(event) => setAction(event.target.value)} required /></label>
    <div className="report-note"><ShieldCheck size={15} /> Equipment stays unavailable until a lab assistant verifies your repair.</div>
    {error && <div className="form-error" role="alert">{error}</div>}<div className="modal-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy}>{busy ? 'Submitting…' : 'Send for verification'} <ArrowRight size={16} /></button></div>
  </form></section></div>
}

function RejectVerificationModal({ issue, busy, onClose, onSubmit }) {
  const [reason, setReason] = useState('')
  async function submit(event) {
    event.preventDefault()
    await onSubmit(reason)
  }
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose() }}><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="reject-title"><div className="modal-heading"><div><span className="modal-icon reject-icon"><Wrench size={18} /></span><div><h2 id="reject-title">Return repair for more work</h2><p>{issue.ticketId} · {issue.equipment?.name || 'Equipment'}</p></div></div><button className="icon-button" aria-label="Close dialog" disabled={busy} onClick={onClose}><X size={19} /></button></div><form className="report-form" onSubmit={submit}>
    <label>What still needs attention?<textarea rows="4" maxLength="1200" minLength="8" placeholder="Explain what didn’t pass the check…" value={reason} onChange={(event) => setReason(event.target.value)} required /></label>
    <div className="report-note"><ShieldCheck size={15} /> Your note will be added to the ticket history for the technician.</div>
    <div className="modal-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={onClose}>Cancel</button><button className="button button-primary" disabled={busy}>{busy ? 'Returning…' : 'Return to technician'} <ArrowRight size={16} /></button></div>
  </form></section></div>
}

function StatusBadge({ status }) {
  const labels = { REPORTED: 'Reported', ACKNOWLEDGED: 'Acknowledged', UNDER_REPAIR: 'Under repair', REPAIR_COMPLETED_PENDING_VERIFICATION: 'Needs verification', VERIFIED: 'Verified', RESOLVED: 'Resolved' }
  const tone = status === 'VERIFIED' || status === 'RESOLVED' ? 'status-green' : status === 'UNDER_REPAIR' || status === 'ACKNOWLEDGED' ? 'status-blue' : status === 'REPAIR_COMPLETED_PENDING_VERIFICATION' ? 'status-violet' : 'status-amber'
  return <span className={`status-badge ${tone}`}><i />{labels[status] || shortStatus(status || 'Unknown')}</span>
}

function EmptyState({ icon: Icon, title, text, action, compact = false }) {
  return <div className={`empty-state ${compact ? 'empty-compact' : ''}`}><span className="empty-icon"><Icon size={19} /></span><h3>{title}</h3><p>{text}</p>{action}</div>
}

function ChartSkeleton() {
  return <div className="chart-loading" aria-label="Loading chart"><span /><span /><span /><span /><span /></div>
}

function ConnectionNotice({ message, onRetry }) {
  return <div className="connection-notice"><span><Activity size={16} /></span><div><b>We couldn’t load the latest campus data.</b><p>{message}</p></div><button className="text-button" onClick={onRetry}>Try again</button></div>
}

function RestrictedPage() {
  return <div className="page-content"><PageHeading eyebrow="ACCESS CONTROL" title="This view is restricted" description="Your account doesn’t have permission to view this workspace area." /><Link className="button button-secondary" to="/">Return to overview <ArrowRight size={15} /></Link></div>
}

function NotFound() {
  return <div className="page-content"><PageHeading eyebrow="NOT FOUND" title="This page moved." description="The link may be outdated, or you may not have access to it." /><Link className="button button-primary" to="/">Back to overview <ArrowRight size={15} /></Link></div>
}

export default App
