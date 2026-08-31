import { useMemo } from 'react'
import { useJarvis } from '../../context/JarvisContext'

/* ============================================================
   VoiceVisualizer — HUD reactor-core style visualizer.
   
   Four states:
   - idle:      slow, dim pulse — concentric rings breathe slowly
   - listening: active waveform — bars react with random heights
   - thinking:  rotating ring — spinner with staggered arcs
   - speaking:  pulsing waveform — bars animate in a wave pattern
   ============================================================ */

export default function VoiceVisualizer({ size = 'lg' }) {
  const { voiceState, stopAudio } = useJarvis()

  const dimensions = {
    sm: { outer: 120, inner: 40, bars: 20 },
    md: { outer: 180, inner: 55, bars: 28 },
    lg: { outer: 260, inner: 80, bars: 36 },
  }

  const dim = dimensions[size] || dimensions.lg
  const barCount = dim.bars

  // Generate bar angles
  const bars = useMemo(() => {
    return Array.from({ length: barCount }, (_, i) => {
      const angle = (i / barCount) * 360
      return { angle, index: i }
    })
  }, [barCount])

  // State-specific label
  const stateLabel = {
    idle: 'Standing By',
    listening: 'Listening',
    thinking: 'Processing',
    speaking: 'Speaking',
  }

  const stateColor = {
    idle: '#4a5568',
    listening: '#00e676',
    thinking: '#ffab00',
    speaking: '#00e5ff',
  }

  const color = stateColor[voiceState] || stateColor.idle

  return (
    <div className="flex flex-col items-center gap-4 select-none">
      {/* Visualizer Container */}
      <div
        onClick={voiceState === 'speaking' ? stopAudio : undefined}
        className={`relative flex items-center justify-center ${voiceState === 'speaking' ? 'cursor-pointer' : ''}`}
        style={{ width: dim.outer, height: dim.outer }}
        title={voiceState === 'speaking' ? 'Click to stop speaking' : undefined}
      >
        {/* Outer Glow Ring */}
        <div
          className="absolute inset-0 rounded-full transition-all duration-700"
          style={{
            border: `1px solid ${color}33`,
            boxShadow: voiceState !== 'idle'
              ? `0 0 30px ${color}22, 0 0 60px ${color}11, inset 0 0 30px ${color}08`
              : 'none',
            animation: voiceState === 'idle'
              ? 'ringPulse 4s ease-in-out infinite'
              : voiceState === 'thinking'
              ? 'ringRotate 3s linear infinite'
              : 'ringPulse 1.5s ease-in-out infinite',
          }}
        />

        {/* Middle Ring */}
        <div
          className="absolute rounded-full transition-all duration-500"
          style={{
            width: dim.outer * 0.75,
            height: dim.outer * 0.75,
            border: `1px solid ${color}22`,
            animation: voiceState === 'thinking'
              ? 'ringRotate 5s linear infinite reverse'
              : 'ringPulse 3s ease-in-out infinite 0.5s',
          }}
        />

        {/* Audio Bars (radial) */}
        <div className="absolute inset-0 flex items-center justify-center">
          {bars.map(({ angle, index }) => {
            const radians = (angle * Math.PI) / 180
            const barMaxHeight = (dim.outer - dim.inner) / 2 - 15
            const cx = dim.outer / 2
            const cy = dim.outer / 2
            const innerRadius = dim.inner / 2 + 10

            // Calculate bar position
            const x = cx + innerRadius * Math.cos(radians)
            const y = cy + innerRadius * Math.sin(radians)

            // State-specific animation
            let barStyle = {}
            if (voiceState === 'listening') {
              barStyle = {
                animation: `barBounce ${0.3 + Math.random() * 0.5}s ease-in-out infinite`,
                animationDelay: `${index * 0.02}s`,
                transformOrigin: 'bottom',
              }
            } else if (voiceState === 'speaking') {
              barStyle = {
                animation: `waveMove ${0.6 + Math.sin(index * 0.3) * 0.3}s ease-in-out infinite`,
                animationDelay: `${index * 0.04}s`,
                transformOrigin: 'bottom',
              }
            } else if (voiceState === 'thinking') {
              barStyle = {
                opacity: ((index % 3 === 0) ? 0.7 : 0.2),
                transform: `scaleY(${0.3 + (Math.sin(Date.now() / 300 + index) + 1) * 0.35})`,
                transition: 'all 0.3s ease',
              }
            } else {
              barStyle = {
                animation: `ringPulse 3s ease-in-out infinite`,
                animationDelay: `${index * 0.08}s`,
                transform: 'scaleY(0.3)',
              }
            }

            return (
              <div
                key={index}
                className="absolute"
                style={{
                  left: x - 1.5,
                  top: y - barMaxHeight / 2,
                  width: 3,
                  height: barMaxHeight,
                  transform: `rotate(${angle + 90}deg)`,
                }}
              >
                <div
                  className="w-full rounded-full transition-colors duration-500"
                  style={{
                    height: '100%',
                    backgroundColor: color,
                    opacity: voiceState === 'idle' ? 0.15 : 0.6,
                    ...barStyle,
                  }}
                />
              </div>
            )
          })}
        </div>

        {/* Inner Core */}
        <div
          className="absolute rounded-full flex items-center justify-center transition-all duration-500"
          style={{
            width: dim.inner,
            height: dim.inner,
            background: `radial-gradient(circle, ${color}15 0%, transparent 70%)`,
            border: `1.5px solid ${color}44`,
            boxShadow: voiceState !== 'idle' ? `0 0 20px ${color}33, inset 0 0 15px ${color}11` : 'none',
          }}
        >
          <span
            className="font-orbitron font-bold transition-all duration-500"
            style={{
              fontSize: dim.inner * 0.22,
              color: color,
              textShadow: voiceState !== 'idle' ? `0 0 10px ${color}88` : 'none',
            }}
          >
            {voiceState === 'speaking' ? '⏹' : 'J'}
          </span>
        </div>
      </div>

      {/* State Label */}
      <div className="flex flex-col items-center gap-1">
        <span
          className="font-orbitron text-sm font-semibold tracking-widest uppercase transition-colors duration-500"
          style={{ color }}
        >
          {stateLabel[voiceState] || 'Standby'}
        </span>
        <div
          className="h-0.5 rounded-full transition-all duration-500"
          style={{
            width: voiceState === 'idle' ? 20 : 60,
            backgroundColor: `${color}66`,
          }}
        />

        {/* Interactive Stop Speaking button when JARVIS is talking */}
        {voiceState === 'speaking' && (
          <button
            onClick={stopAudio}
            className="mt-2 px-3 py-1 rounded-full text-xs font-orbitron bg-jarvis-red/20 border border-jarvis-red/50
                       text-jarvis-red hover:bg-jarvis-red/30 transition-all duration-200 animate-pulse flex items-center gap-1.5 cursor-pointer shadow-glow-sm"
            title="Stop JARVIS voice"
          >
            <span>⏹</span>
            <span>Stop Speaking</span>
          </button>
        )}
      </div>
    </div>
  )
}
