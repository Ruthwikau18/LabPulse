import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Activity, AlertTriangle, CheckCircle2, Clock3, Download, Printer, Timer, Wrench } from 'lucide-react'
import api, { getErrorMessage } from '../services/api'
import { formatDate } from '../utils/formatters'

const ActivityChart = lazy(() => import('../components/ActivityChart.jsx'))
const PriorityChart = lazy(() => import('../components/PriorityChart.jsx'))

export default function AnalyticsPage({ user, search, notify }) {
  const [summary, setSummary] = useState(null)
  const [labs, setLabs] = useState([])
  const [labId, setLabId] = useState('')
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [summaryResponse, labsResponse] = await Promise.all([
        api.get('/api/analytics/summary', { params: labId ? { labId } : undefined }),
        api.get('/api/labs'),
      ])
      setSummary(summaryResponse.data.data)
      setLabs(labsResponse.data.data.items)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [labId])

  useEffect(() => {
    Promise.resolve().then(reload)
  }, [reload])

  async function exportCsv() {
    setExporting(true)
    setError('')
    try {
      const { data } = await api.get('/api/issues/export.csv', {
        params: labId ? { labId } : undefined,
        responseType: 'blob',
      })
      const url = window.URL.createObjectURL(data)
      const link = document.createElement('a')
      link.href = url
      link.download = `labpulse-analytics-tickets-${new Date().toISOString().slice(0, 10)}.csv`
      link.hidden = true
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => window.URL.revokeObjectURL(url), 0)
      if (notify) notify('Ticket report CSV downloaded.')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setExporting(false)
    }
  }

  const query = search.trim().toLowerCase()
  const categories = (summary?.categoryDistribution || []).filter((item) => item.name.toLowerCase().includes(query))
  const repeatFaults = (summary?.repeatFaults || []).filter((item) =>
    `${item.equipmentName} ${item.assetTag} ${item.labName} ${item.categoryName}`.toLowerCase().includes(query),
  )
  const downtimeAssets = (summary?.topDowntimeEquipment || []).filter((item) =>
    `${item.equipmentName} ${item.assetTag} ${item.labName}`.toLowerCase().includes(query),
  )

  return (
    <div className="page-content">
      <div className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" />CAMPUS INSIGHTS</div>
          <h1>Insights & reports</h1>
          <p>Resolution performance, equipment downtime, and repeat-fault patterns computed from database records.</p>
        </div>
        <div className="issue-heading-actions">
          <select
            className="toolbar-select"
            aria-label="Filter analytics by laboratory"
            value={labId}
            onChange={(event) => setLabId(event.target.value)}
          >
            <option value="">All laboratories</option>
            {labs.map((lab) => (
              <option key={lab._id} value={lab._id}>{lab.name}</option>
            ))}
          </select>
          {user?.role === 'ADMIN' && (
            <button className="button button-secondary" disabled={exporting} onClick={exportCsv}>
              <Download size={15} /> {exporting ? 'Preparing…' : 'Export CSV'}
            </button>
          )}
          <button className="button button-secondary" onClick={() => window.print()}>
            <Printer size={16} /> Print report
          </button>
        </div>
      </div>

      {error && (
        <div className="connection-notice">
          <span><Activity size={16} /></span>
          <div><b>We couldn’t load the latest campus data.</b><p>{error}</p></div>
          <button className="text-button" onClick={reload}>Try again</button>
        </div>
      )}

      <section className="analytics-kpi-grid" aria-label="Operational metrics">
        <article className="stat-card">
          <div className="stat-icon blue"><Wrench size={18} /></div>
          <div className="stat-label">Total recorded faults</div>
          {loading ? <div className="stat-skeleton" /> : <div className="stat-value">{summary?.totalFaults ?? 0}</div>}
          <div className="stat-bottom"><span>Across selected scope</span></div>
        </article>
        <article className="stat-card">
          <div className="stat-icon amber"><AlertTriangle size={18} /></div>
          <div className="stat-label">Active open faults</div>
          {loading ? <div className="stat-skeleton" /> : <div className="stat-value">{(summary?.openFaults || 0) + (summary?.underRepair || 0) + (summary?.pendingVerification || 0)}</div>}
          <div className="stat-bottom"><span>Waiting, in repair, or pending check</span></div>
        </article>
        <article className="stat-card">
          <div className="stat-icon green"><CheckCircle2 size={18} /></div>
          <div className="stat-label">Avg resolution time</div>
          {loading ? <div className="stat-skeleton" /> : <div className="stat-value">{summary?.avgResolutionHours == null ? '—' : `${summary.avgResolutionHours}h`}</div>}
          <div className="stat-bottom"><span>Report timestamp to verified fix</span></div>
        </article>
        <article className="stat-card">
          <div className="stat-icon violet"><Timer size={18} /></div>
          <div className="stat-label">Total equipment downtime</div>
          {loading ? <div className="stat-skeleton" /> : <div className="stat-value">{summary?.totalDowntimeHours ? `${summary.totalDowntimeHours}h` : '0h'}</div>}
          <div className="stat-bottom"><span>Verified out-of-service duration</span></div>
        </article>
      </section>

      <div className="insights-grid">
        <div className="panel insight-panel">
          <div className="panel-heading"><div><h2>Priority breakdown</h2><p>Tickets by severity level</p></div></div>
          {summary?.priorityDistribution?.some((item) => item.count > 0) ? (
            <Suspense fallback={<div className="chart-loading" />}>
              <PriorityChart data={summary.priorityDistribution} />
            </Suspense>
          ) : (
            <div className="empty-state empty-compact">
              <span className="empty-icon"><Activity size={19} /></span>
              <h3>No priority records yet</h3>
              <p>Priority counts appear once faults are reported.</p>
            </div>
          )}
        </div>

        <div className="panel insight-panel">
          <div className="panel-heading"><div><h2>Fault categories</h2><p>Reports by issue type</p></div></div>
          {categories.length ? (
            <div className="category-list">
              {categories.map((item) => (
                <div className="category-row" key={item.name}>
                  <span>{item.name}</span>
                  <div className="category-track"><i style={{ width: `${item.percentage}%` }} /></div>
                  <b>{item.count}</b>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state empty-compact">
              <span className="empty-icon"><Activity size={19} /></span>
              <h3>No category data yet</h3>
              <p>Category insights appear as reports come in.</p>
            </div>
          )}
        </div>
      </div>

      <div className="panel trend-panel">
        <div className="panel-heading"><div><h2>Weekly ticket activity</h2><p>Reported compared with resolved, last 7 days</p></div></div>
        {summary?.weeklyTrend?.length ? (
          <Suspense fallback={<div className="chart-loading" />}>
            <ActivityChart data={summary.weeklyTrend} />
          </Suspense>
        ) : (
          <div className="empty-state empty-compact">
            <span className="empty-icon"><Activity size={19} /></span>
            <h3>Insights build as data comes in</h3>
            <p>No tickets have been recorded in this period.</p>
          </div>
        )}
      </div>

      <section className="analytics-tables-grid">
        <div className="panel">
          <div className="panel-heading">
            <div><h2>Repeat faults</h2><p>Equipment with 2+ incidents in the same category</p></div>
            <Clock3 size={16} style={{ color: '#8a9995' }} />
          </div>
          {repeatFaults.length ? (
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>EQUIPMENT</th><th>CATEGORY</th><th>REPORTS</th><th>LAST REPORTED</th></tr></thead>
                <tbody>
                  {repeatFaults.map((row) => (
                    <tr key={`${row.equipmentId}-${row.categoryName}`}>
                      <td><b>{row.equipmentName}</b><small className="table-sub">{row.assetTag} · {row.labName}</small></td>
                      <td>{row.categoryName}</td>
                      <td><b>{row.count}</b></td>
                      <td>{formatDate(row.lastReportedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state empty-compact">
              <span className="empty-icon"><CheckCircle2 size={18} /></span>
              <h3>No repeat faults detected</h3>
              <p>Equipment with recurring faults in the same category will surface here.</p>
            </div>
          )}
        </div>

        <div className="panel">
          <div className="panel-heading">
            <div><h2>Equipment downtime</h2><p>Top assets by verified out-of-service hours</p></div>
            <Timer size={16} style={{ color: '#8a9995' }} />
          </div>
          {downtimeAssets.length ? (
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>EQUIPMENT</th><th>LAB</th><th>INCIDENTS</th><th>DOWNTIME</th></tr></thead>
                <tbody>
                  {downtimeAssets.map((row) => (
                    <tr key={row.equipmentId}>
                      <td><b>{row.equipmentName}</b><small className="table-sub">{row.assetTag}</small></td>
                      <td>{row.labName}</td>
                      <td>{row.incidents}</td>
                      <td><b>{row.downtimeHours}h</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state empty-compact">
              <span className="empty-icon"><Timer size={18} /></span>
              <h3>No completed downtime logs yet</h3>
              <p>Downtime is computed once repairs are independently verified.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
