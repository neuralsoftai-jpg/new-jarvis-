import React, { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'

export default function Login() {
  const { login, savedUser, rememberMe: initialRemember } = useAuth()
  const [username, setUsername] = useState(savedUser || 'golu')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(initialRemember || false)
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)

  useEffect(() => {
    if (savedUser) {
      setUsername(savedUser)
      setRememberMe(true)
    }
  }, [savedUser])

  const handleSubmit = (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    setTimeout(() => {
      const res = login(username.trim(), password.trim(), rememberMe)
      if (res.success) {
        setSuccess(true)
      } else {
        setError(res.message)
        setLoading(false)
      }
    }, 450)
  }

  return (
    <div className="relative min-h-screen w-full flex items-center justify-center bg-[#070b12] overflow-hidden px-4 select-none">
      {/* Background Cyber Glow & Arc Circles */}
      <div className="absolute inset-0 hud-grid opacity-40 pointer-events-none" />
      <div className="absolute w-[500px] h-[500px] bg-jarvis-cyan/5 rounded-full blur-3xl pointer-events-none animate-pulse" />
      <div className="absolute -top-32 -right-32 w-96 h-96 bg-jarvis-blue/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -left-32 w-96 h-96 bg-jarvis-purple/10 rounded-full blur-3xl pointer-events-none" />

      {/* Main Glassmorphism Login Card */}
      <div className="relative w-full max-w-md z-10">
        {/* Outer glowing border card */}
        <div className="relative bg-[#0d1424]/90 backdrop-blur-xl border border-jarvis-cyan/30 rounded-2xl p-8 shadow-[0_0_50px_rgba(0,229,255,0.15)] transition-all duration-300">
          
          {/* Top Corner Decors */}
          <div className="absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-jarvis-cyan/60" />
          <div className="absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-jarvis-cyan/60" />
          <div className="absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-jarvis-cyan/60" />
          <div className="absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-jarvis-cyan/60" />

          {/* Header & Logo */}
          <div className="text-center mb-8">
            <div className="relative inline-flex items-center justify-center mb-4">
              {/* Spinning Arc Reactor Ring */}
              <div className="w-20 h-20 rounded-full border-2 border-jarvis-cyan/20 border-t-jarvis-cyan animate-spin" />
              <div className="absolute w-14 h-14 rounded-full border border-jarvis-cyan/40 flex items-center justify-center bg-jarvis-cyan/10 shadow-[0_0_20px_#00e5ff66]">
                <span className="text-jarvis-cyan text-2xl font-orbitron font-bold">◈</span>
              </div>
            </div>

            <h1 className="font-orbitron text-2xl font-bold tracking-widest text-gradient-cyan">
              JARVIS CORE
            </h1>
            <p className="text-xs font-inter uppercase tracking-widest text-jarvis-text-dim mt-1">
              Authentication & Security Clearance
            </p>
          </div>

          {/* Error Alert */}
          {error && (
            <div className="mb-5 px-4 py-2.5 rounded-lg bg-jarvis-red/10 border border-jarvis-red/40 text-jarvis-red text-xs font-inter flex items-center gap-2 animate-shake">
              <span className="text-base">⚠</span>
              <span>{error}</span>
            </div>
          )}

          {/* Success Alert */}
          {success && (
            <div className="mb-5 px-4 py-2.5 rounded-lg bg-jarvis-green/10 border border-jarvis-green/40 text-jarvis-green text-xs font-inter flex items-center gap-2 animate-pulse">
              <span className="text-base">✓</span>
              <span>Identity Verified. Initializing Systems...</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Username Input */}
            <div>
              <label className="block text-xs font-rajdhani font-semibold tracking-wider text-jarvis-text-secondary uppercase mb-1.5">
                Username / Call-Sign
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter username (e.g. golu)"
                  required
                  autoFocus
                  className="w-full bg-[#0a0f1d] border border-jarvis-border/80 focus:border-jarvis-cyan rounded-lg px-4 py-2.5 text-sm text-jarvis-text-primary placeholder:text-jarvis-text-dim focus:outline-none focus:ring-1 focus:ring-jarvis-cyan/50 font-inter transition-all"
                />
                <div className="absolute right-3 top-2.5 text-jarvis-text-dim text-xs">
                  USER
                </div>
              </div>
            </div>

            {/* Password Input */}
            <div>
              <label className="block text-xs font-rajdhani font-semibold tracking-wider text-jarvis-text-secondary uppercase mb-1.5">
                Security Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password (e.g. golu0000)"
                  required
                  className="w-full bg-[#0a0f1d] border border-jarvis-border/80 focus:border-jarvis-cyan rounded-lg px-4 py-2.5 text-sm text-jarvis-text-primary placeholder:text-jarvis-text-dim focus:outline-none focus:ring-1 focus:ring-jarvis-cyan/50 font-inter transition-all pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-jarvis-text-dim hover:text-jarvis-cyan text-xs transition-colors cursor-pointer"
                  title={showPassword ? 'Hide Password' : 'Show Password'}
                >
                  {showPassword ? 'HIDE' : 'SHOW'}
                </button>
              </div>
            </div>

            {/* Remember Me Checkbox */}
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2.5 cursor-pointer group">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded bg-[#0a0f1d] border-jarvis-border border text-jarvis-cyan focus:ring-0 focus:ring-offset-0 cursor-pointer accent-jarvis-cyan"
                />
                <span className="text-xs font-rajdhani font-medium text-jarvis-text-secondary group-hover:text-jarvis-cyan transition-colors">
                  Remember Me (Save Login)
                </span>
              </label>

              <span className="text-[10px] font-mono text-jarvis-cyan/70 tracking-widest uppercase">
                SECURE 256-BIT
              </span>
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              disabled={loading || success}
              className="w-full mt-2 relative overflow-hidden py-3 rounded-lg font-orbitron text-xs font-bold tracking-widest uppercase
                         bg-gradient-to-r from-jarvis-cyan/80 to-jarvis-blue/80 hover:from-jarvis-cyan hover:to-jarvis-blue
                         text-black shadow-[0_0_25px_rgba(0,229,255,0.4)] hover:shadow-[0_0_35px_rgba(0,229,255,0.6)]
                         transition-all duration-300 transform active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="w-3.5 h-3.5 rounded-full border-2 border-black border-t-transparent animate-spin" />
                  AUTHENTICATING...
                </span>
              ) : success ? (
                'ACCESS GRANTED'
              ) : (
                'AUTHENTICATE & ENTER'
              )}
            </button>
          </form>

          {/* Footer Security Badges */}
          <div className="mt-6 pt-4 border-t border-jarvis-border/50 flex items-center justify-between text-[11px] text-jarvis-text-dim font-inter">
            <span>DEFCON 1 PROTOCOL</span>
            <span className="text-jarvis-cyan">STARK INDUSTRIES</span>
          </div>
        </div>
      </div>
    </div>
  )
}
