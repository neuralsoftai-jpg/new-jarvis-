import { useState, useEffect, useRef } from 'react'
import { useJarvis } from '../../context/JarvisContext'
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts'

/* ============================================================
   SystemStatsChart — Live CPU/RAM line chart using Recharts.
   Keeps a rolling 60-point history updated by WebSocket stats.
   ============================================================ */

const MAX_POINTS = 60

export default function SystemStatsChart() {
  const { systemStats } = useJarvis()
  const [history, setHistory] = useState([])
  const lastUpdate = useRef(0)

  // Append new data point on each stats update (throttled to ~1 per second)
  useEffect(() => {
    const now = Date.now()
    if (now - lastUpdate.current < 1000) return
    lastUpdate.current = now

    setHistory(prev => {
      const next = [
        ...prev,
        {
          time: new Date().toLocaleTimeString('en-US', { hour12: false, minute: '2-digit', second: '2-digit' }),
          cpu: Math.round(systemStats.cpu),
          ram: Math.round(systemStats.ram),
        },
      ]
      return next.slice(-MAX_POINTS)
    })
  }, [systemStats])

  const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null
    return (
      <div className="bg-jarvis-bg-card border border-jarvis-border rounded-lg px-3 py-2 shadow-xl">
        <p className="text-xs text-jarvis-text-dim font-inter mb-1">{label}</p>
        {payload.map((entry, i) => (
          <p key={i} className="text-xs font-inter" style={{ color: entry.color }}>
            {entry.name}: {entry.value}%
          </p>
        ))}
      </div>
    )
  }

  return (
    <div className="card-glow p-4">
      <h3 className="font-rajdhani font-semibold text-jarvis-text-primary text-sm mb-3 flex items-center gap-2">
        <span className="w-1.5 h-1.5 rounded-full bg-jarvis-cyan" />
        System Resources
      </h3>
      <div className="h-40">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={history} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="cpuGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#00e5ff" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#00e5ff" stopOpacity={0} />
              </linearGradient>
              <linearGradient id="ramGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#2979ff" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#2979ff" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1a254022" />
            <XAxis
              dataKey="time"
              tick={{ fontSize: 10, fill: '#4a5568' }}
              axisLine={{ stroke: '#1a2540' }}
              tickLine={false}
              interval="preserveStartEnd"
            />
            <YAxis
              domain={[0, 100]}
              tick={{ fontSize: 10, fill: '#4a5568' }}
              axisLine={{ stroke: '#1a2540' }}
              tickLine={false}
            />
            <Tooltip content={<CustomTooltip />} />
            <Area
              type="monotone"
              dataKey="cpu"
              name="CPU"
              stroke="#00e5ff"
              fill="url(#cpuGradient)"
              strokeWidth={1.5}
              dot={false}
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="ram"
              name="RAM"
              stroke="#2979ff"
              fill="url(#ramGradient)"
              strokeWidth={1.5}
              dot={false}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      {/* Legend */}
      <div className="flex items-center gap-4 mt-2 justify-center">
        <div className="flex items-center gap-1.5 text-xs font-inter text-jarvis-text-secondary">
          <div className="w-3 h-0.5 bg-jarvis-cyan rounded" />
          CPU {Math.round(systemStats.cpu)}%
        </div>
        <div className="flex items-center gap-1.5 text-xs font-inter text-jarvis-text-secondary">
          <div className="w-3 h-0.5 bg-jarvis-blue rounded" />
          RAM {Math.round(systemStats.ram)}%
        </div>
      </div>
    </div>
  )
}
