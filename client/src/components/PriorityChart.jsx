import {
  Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'

const colors = {
  CRITICAL: '#b4433d',
  HIGH: '#c98229',
  MEDIUM: '#4d7da8',
  LOW: '#8a98a4',
}

export default function PriorityChart({ data = [] }) {
  const chartData = data.map((item) => ({
    label: item.priority.charAt(0) + item.priority.slice(1).toLowerCase(),
    priority: item.priority,
    count: item.count,
  }))
  return (
    <div className="chart-wrap priority-chart-wrap">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 10, right: 12, left: -24, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#edf0f2" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: '#7f8994', fontSize: 11 }} />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#9299a5', fontSize: 11 }} />
          <Tooltip contentStyle={{ border: '1px solid #e8ebee', borderRadius: 10, boxShadow: '0 8px 24px #172e3b12' }} />
          <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={38}>
            {chartData.map((entry) => (
              <Cell key={entry.priority} fill={colors[entry.priority] || '#0d907e'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
