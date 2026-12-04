import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useChartColors } from '../services/theme'

const axis = (c, fontSize = 11) => ({ fontSize, fill: c.axis })
const tooltipStyle = (c) => ({
  borderRadius: 12,
  border: `1px solid ${c.gridStrong}`,
  boxShadow: c.tooltipShadow,
  fontSize: 12,
  background: c.tooltipBg,
  color: c.tooltipText,
})

export function CategoryBars({ categories = [] }) {
  const c = useChartColors()
  const data = categories.map((c) => ({ name: c.name.replace('Relevant ', ''), score: Math.round(c.score) }))
  const color = (value) => (value >= 65 ? c.green : value >= 40 ? c.blue : c.amber)
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 12, top: 4, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={c.grid} />
        <XAxis type="number" domain={[0, 100]} tick={axis(c)} axisLine={false} tickLine={false} />
        <YAxis dataKey="name" type="category" width={105} tick={axis(c)} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: c.cursor, stroke: c.gridStrong }} contentStyle={tooltipStyle(c)} formatter={(v) => [`${v}/100`, 'Score']} />
        <Bar dataKey="score" radius={[0, 8, 8, 0]} barSize={16}>
          {data.map((entry, index) => (
            <Cell key={index} fill={color(entry.score)} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

export function WeakSkillsChart({ skills = [] }) {
  const c = useChartColors()
  const data = skills.slice(0, 8).map((s) => ({
    name: s.skill.length > 18 ? `${s.skill.slice(0, 16)}…` : s.skill,
    missing: s.missing || 0,
    partial: s.partial || 0,
  }))
  return (
    <ResponsiveContainer width="100%" height={260}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16, top: 4, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={c.grid} />
        <XAxis type="number" allowDecimals={false} tick={axis(c)} axisLine={false} tickLine={false} />
        <YAxis dataKey="name" type="category" width={110} tick={axis(c)} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: c.cursor, stroke: c.gridStrong }} contentStyle={tooltipStyle(c)} />
        <Bar dataKey="missing" stackId="a" fill={c.red} radius={[0, 0, 0, 0]} barSize={14} name="Missing" />
        <Bar dataKey="partial" stackId="a" fill={c.amber} radius={[0, 6, 6, 0]} barSize={14} name="Partial" />
      </BarChart>
    </ResponsiveContainer>
  )
}

export function ScoreTrend({ data = [], dataKey = 'score', height = 240 }) {
  const c = useChartColors()
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={c.grid} />
        <XAxis dataKey="label" tick={axis(c)} axisLine={false} tickLine={false} />
        <YAxis domain={[0, 100]} tick={axis(c)} axisLine={false} tickLine={false} width={28} />
        <Tooltip cursor={{ fill: c.cursor, stroke: c.gridStrong }} contentStyle={tooltipStyle(c)} />
        <Line
          type="monotone"
          dataKey={dataKey}
          stroke={c.blue}
          strokeWidth={2.5}
          dot={{ r: 3, fill: c.blue }}
          activeDot={{ r: 5 }}
        />
      </LineChart>
    </ResponsiveContainer>
  )
}

export function CategoryRadar({ evaluations = [] }) {
  const c = useChartColors()
  const dims = [
    ['technical_accuracy', 'Technical'],
    ['conceptual_understanding', 'Concepts'],
    ['communication', 'Communication'],
    ['problem_solving', 'Problem solving'],
    ['relevance', 'Relevance'],
    ['completeness', 'Completeness'],
  ]
  const data = dims.map(([key, label]) => {
    const values = evaluations.map((e) => Number(e.scores?.[key] ?? 0)).filter((n) => !Number.isNaN(n))
    const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0
    return { dimension: label, score: Math.round(avg) }
  })
  return (
    <ResponsiveContainer width="100%" height={270}>
      <RadarChart data={data} outerRadius="72%">
        <PolarGrid stroke={c.gridStrong} />
        <PolarAngleAxis dataKey="dimension" tick={{ fontSize: 10, fill: c.axisStrong }} />
        <Radar dataKey="score" stroke={c.violet} fill={c.violet} fillOpacity={0.22} />
        <Tooltip cursor={{ fill: c.cursor, stroke: c.gridStrong }} contentStyle={tooltipStyle(c)} formatter={(v) => [`${v}/100`, 'Average']} />
      </RadarChart>
    </ResponsiveContainer>
  )
}
