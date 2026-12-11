import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'

export default function ActivityChart({ data }) {
  return <div className="chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data} margin={{ top: 10, right: 4, left: -20, bottom: 0 }}>
    <defs><linearGradient id="reportedFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0d907e" stopOpacity={0.17} /><stop offset="95%" stopColor="#0d907e" stopOpacity={0} /></linearGradient></defs>
    <CartesianGrid vertical={false} stroke="#edf0f2" />
    <XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: '#9299a5', fontSize: 11 }} dy={10} />
    <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#9299a5', fontSize: 11 }} />
    <Tooltip contentStyle={{ border: '1px solid #e8ebee', borderRadius: 10, boxShadow: '0 8px 24px #172e3b12' }} />
    <Area type="monotone" dataKey="reported" stroke="#0d907e" strokeWidth={2.2} fill="url(#reportedFill)" />
    <Area type="monotone" dataKey="resolved" stroke="#a8b7c2" strokeWidth={1.8} fill="none" />
  </AreaChart></ResponsiveContainer></div>
}
