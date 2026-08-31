import { useState, useEffect } from 'react'
import { useJarvis } from '../context/JarvisContext'
import { useApi } from '../hooks/useApi'
import PageWrapper from '../components/layout/PageWrapper'
import Card from '../components/shared/Card'
import ConfirmModal from '../components/shared/ConfirmModal'
import EmptyState from '../components/shared/EmptyState'

/* ============================================================
   Self-Evolution & Updates Page
   Shows all AI self-generated code updates, sandbox testing
   audit logs, and git checkpoints with 1-click rollback.
   ============================================================ */

export default function Updates() {
  const { skills, dispatch } = useJarvis()
  const { get, post } = useApi()
  const [checkpoints, setCheckpoints] = useState([])
  const [auditLogs, setAuditLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [rollbackTarget, setRollbackTarget] = useState(null)
  const [isRollingBack, setIsRollingBack] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [newSkillName, setNewSkillName] = useState('')
  const [newSkillDesc, setNewSkillDesc] = useState('')
  const [newSkillPrompt, setNewSkillPrompt] = useState('')
  const [statusMessage, setStatusMessage] = useState(null)

  const fetchData = async () => {
    try {
      const [cpRes, logsRes] = await Promise.all([
        get('/skills/checkpoints'),
        get('/logs?event_type=skill_created,skill_updated,skill_deleted,skill_failed,rollback_applied'),
      ])
      setCheckpoints(cpRes?.checkpoints || [])
      setAuditLogs(Array.isArray(logsRes) ? logsRes : logsRes?.logs || [])
    } catch (err) {
      console.warn('Failed to load evolution data:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  const handleRollback = async () => {
    if (!rollbackTarget) return
    setIsRollingBack(true)
    try {
      const res = await post('/skills/rollback', { commit_hash: rollbackTarget.hash })
      setStatusMessage({ type: 'success', text: `Restored codebase to checkpoint ${rollbackTarget.short_hash}!` })
      await fetchData()
    } catch (err) {
      setStatusMessage({ type: 'error', text: 'Rollback failed: ' + (err.message || 'Unknown error') })
    } finally {
      setIsRollingBack(false)
      setRollbackTarget(null)
    }
  }

  const handleTriggerGenerate = async (e) => {
    e.preventDefault()
    if (!newSkillName || !newSkillPrompt) return

    setGenerating(true)
    setStatusMessage(null)
    try {
      const res = await post('/skills/generate', {
        name: newSkillName,
        description: newSkillDesc || newSkillName,
        prompt: newSkillPrompt,
      })

      if (res.status === 'success') {
        setStatusMessage({ type: 'success', text: res.message })
        setNewSkillName('')
        setNewSkillDesc('')
        setNewSkillPrompt('')
        await fetchData()
      } else {
        setStatusMessage({ type: 'error', text: res.message || 'Generation failed' })
      }
    } catch (err) {
      setStatusMessage({ type: 'error', text: 'Error during self-update: ' + (err.message || err) })
    } finally {
      setGenerating(false)
    }
  }

  return (
    <PageWrapper title="Self-Evolution & Updates" subtitle="AI self-coding engine, isolated sandboxing & git rollback">
      {/* Security Status Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-jarvis-bg-card border border-jarvis-border p-4 rounded-xl flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-jarvis-green/10 border border-jarvis-green/20 flex items-center justify-center text-jarvis-green text-lg">
            🛡️
          </div>
          <div>
            <div className="text-xs text-jarvis-text-dim uppercase tracking-wider font-orbitron">Core Architecture</div>
            <div className="text-sm font-bold text-jarvis-green font-rajdhani">100% Protected (Read-Only)</div>
          </div>
        </div>

        <div className="bg-jarvis-bg-card border border-jarvis-border p-4 rounded-xl flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-jarvis-cyan/10 border border-jarvis-cyan/20 flex items-center justify-center text-jarvis-cyan text-lg">
            🧪
          </div>
          <div>
            <div className="text-xs text-jarvis-text-dim uppercase tracking-wider font-orbitron">Sandbox Isolation</div>
            <div className="text-sm font-bold text-jarvis-cyan font-rajdhani">AST Scan & Subprocess</div>
          </div>
        </div>

        <div className="bg-jarvis-bg-card border border-jarvis-border p-4 rounded-xl flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-jarvis-amber/10 border border-jarvis-amber/20 flex items-center justify-center text-jarvis-amber text-lg">
            🔄
          </div>
          <div>
            <div className="text-xs text-jarvis-text-dim uppercase tracking-wider font-orbitron">Self-Healing Retries</div>
            <div className="text-sm font-bold text-jarvis-amber font-rajdhani">Max 3 Auto-Retries</div>
          </div>
        </div>

        <div className="bg-jarvis-bg-card border border-jarvis-border p-4 rounded-xl flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 text-lg">
            💾
          </div>
          <div>
            <div className="text-xs text-jarvis-text-dim uppercase tracking-wider font-orbitron">Git Checkpoints</div>
            <div className="text-sm font-bold text-purple-400 font-rajdhani">{checkpoints.length} Checkpoints Saved</div>
          </div>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`mb-6 p-4 rounded-xl border flex items-center justify-between text-sm ${
            statusMessage.type === 'success'
              ? 'bg-jarvis-green/10 border-jarvis-green/30 text-jarvis-green'
              : 'bg-jarvis-red/10 border-jarvis-red/30 text-jarvis-red'
          }`}
        >
          <span>{statusMessage.text}</span>
          <button onClick={() => setStatusMessage(null)} className="text-xs underline hover:opacity-80">
            Dismiss
          </button>
        </div>
      )}

      {/* Manual Request Form & Live Checkpoints */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Generate / Request Skill Box */}
        <div className="lg:col-span-1 bg-jarvis-bg-card border border-jarvis-border rounded-xl p-5 shadow-lg">
          <h3 className="font-orbitron text-sm font-bold text-jarvis-cyan flex items-center gap-2 mb-3">
            <span>⚡</span> Request New Feature / Skill
          </h3>
          <p className="text-xs text-jarvis-text-dim mb-4">
            JARVIS will write Python code, test it inside the isolated sandbox, auto-heal if needed, and register it.
          </p>

          <form onSubmit={handleTriggerGenerate} className="space-y-3">
            <div>
              <label className="text-[11px] font-orbitron text-jarvis-text-secondary uppercase">Skill Name (ID)</label>
              <input
                type="text"
                placeholder="e.g. daily_crypto_tracker"
                value={newSkillName}
                onChange={(e) => setNewSkillName(e.target.value)}
                className="w-full mt-1 bg-jarvis-bg border border-jarvis-border rounded-lg px-3 py-2 text-xs text-jarvis-text-primary focus:border-jarvis-cyan outline-none"
                required
              />
            </div>

            <div>
              <label className="text-[11px] font-orbitron text-jarvis-text-secondary uppercase">Description</label>
              <input
                type="text"
                placeholder="e.g. Fetches top 5 crypto prices"
                value={newSkillDesc}
                onChange={(e) => setNewSkillDesc(e.target.value)}
                className="w-full mt-1 bg-jarvis-bg border border-jarvis-border rounded-lg px-3 py-2 text-xs text-jarvis-text-primary focus:border-jarvis-cyan outline-none"
              />
            </div>

            <div>
              <label className="text-[11px] font-orbitron text-jarvis-text-secondary uppercase">Requirements Prompt</label>
              <textarea
                rows={4}
                placeholder="e.g. Fetch Bitcoin and Ethereum price using CoinGecko public API and return formatted summary."
                value={newSkillPrompt}
                onChange={(e) => setNewSkillPrompt(e.target.value)}
                className="w-full mt-1 bg-jarvis-bg border border-jarvis-border rounded-lg px-3 py-2 text-xs text-jarvis-text-primary focus:border-jarvis-cyan outline-none resize-none"
                required
              />
            </div>

            <button
              type="submit"
              disabled={generating}
              className="w-full btn-primary py-2.5 text-xs flex items-center justify-center gap-2 mt-2"
            >
              {generating ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                  <span>Sandboxing & Generating...</span>
                </>
              ) : (
                <>
                  <span>✦</span>
                  <span>Generate & Sandbox Test</span>
                </>
              )}
            </button>
          </form>
        </div>

        {/* Git Checkpoints & Instant Rollback Timeline */}
        <div className="lg:col-span-2 bg-jarvis-bg-card border border-jarvis-border rounded-xl p-5 shadow-lg flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-orbitron text-sm font-bold text-jarvis-cyan flex items-center gap-2">
              <span>🕒</span> Git Checkpoint History & Rollback
            </h3>
            <button
              onClick={fetchData}
              className="text-xs text-jarvis-text-dim hover:text-jarvis-cyan transition-colors"
            >
              ↻ Refresh
            </button>
          </div>
          <p className="text-xs text-jarvis-text-dim mb-4">
            Every self-update creates a safety checkpoint. Click "Rollback" to instantly restore that exact state.
          </p>

          <div className="flex-1 overflow-y-auto max-h-[380px] space-y-3 pr-1">
            {checkpoints.length === 0 ? (
              <div className="text-center py-10 text-xs text-jarvis-text-dim">No checkpoints recorded yet.</div>
            ) : (
              checkpoints.map((cp, idx) => (
                <div
                  key={cp.hash}
                  className="bg-jarvis-bg border border-jarvis-border rounded-lg p-3 flex items-center justify-between hover:border-jarvis-cyan/40 transition-all"
                >
                  <div className="flex items-start gap-3">
                    <div className="px-2 py-1 bg-purple-500/10 border border-purple-500/20 rounded text-[11px] font-mono text-purple-300">
                      {cp.short_hash}
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-jarvis-text-primary">{cp.message}</div>
                      <div className="text-[10px] text-jarvis-text-dim mt-0.5">{cp.timestamp}</div>
                    </div>
                  </div>

                  {idx !== 0 && (
                    <button
                      onClick={() => setRollbackTarget(cp)}
                      className="btn-danger text-[11px] px-3 py-1.5 ml-3 shrink-0"
                    >
                      ↩ Rollback
                    </button>
                  )}
                  {idx === 0 && (
                    <span className="text-[10px] uppercase font-orbitron px-2 py-1 bg-jarvis-green/10 text-jarvis-green rounded border border-jarvis-green/20">
                      Current
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Audit Log of Self-Update Actions */}
      <div className="bg-jarvis-bg-card border border-jarvis-border rounded-xl p-5 shadow-lg">
        <h3 className="font-orbitron text-sm font-bold text-jarvis-cyan mb-3 flex items-center gap-2">
          <span>📜</span> Self-Update Audit Trail
        </h3>
        <p className="text-xs text-jarvis-text-dim mb-4">
          Complete audit trail of all AI self-coding actions, security scans, and status results.
        </p>

        {auditLogs.length === 0 ? (
          <div className="text-center py-8 text-xs text-jarvis-text-dim">No audit logs recorded yet.</div>
        ) : (
          <div className="space-y-2">
            {auditLogs.map((log) => (
              <div
                key={log.id || log.timestamp}
                className="bg-jarvis-bg border border-jarvis-border rounded-lg p-3 flex items-start justify-between text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-orbitron uppercase ${
                        log.severity === 'success'
                          ? 'bg-jarvis-green/20 text-jarvis-green border border-jarvis-green/30'
                          : log.severity === 'warning'
                          ? 'bg-jarvis-amber/20 text-jarvis-amber border border-jarvis-amber/30'
                          : log.severity === 'error'
                          ? 'bg-jarvis-red/20 text-jarvis-red border border-jarvis-red/30'
                          : 'bg-jarvis-cyan/20 text-jarvis-cyan border border-jarvis-cyan/30'
                      }`}
                    >
                      {log.event_type}
                    </span>
                    <span className="text-jarvis-text-primary font-medium">{log.description}</span>
                  </div>
                  {log.details && (
                    <pre className="text-[10px] text-jarvis-text-dim font-mono bg-jarvis-bg-card p-1.5 rounded mt-1 overflow-x-auto max-w-2xl">
                      {typeof log.details === 'string' ? log.details : JSON.stringify(log.details, null, 2)}
                    </pre>
                  )}
                </div>
                <div className="text-[10px] text-jarvis-text-dim shrink-0 ml-4">
                  {log.timestamp ? new Date(log.timestamp).toLocaleString() : ''}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Rollback Confirm Modal */}
      <ConfirmModal
        isOpen={!!rollbackTarget}
        onCancel={() => setRollbackTarget(null)}
        onConfirm={handleRollback}
        title="Confirm Codebase Rollback"
        message={`Are you sure you want to restore the codebase to checkpoint "${rollbackTarget?.short_hash}" (${rollbackTarget?.message})? Any changes made after this point will be reverted.`}
        confirmLabel={isRollingBack ? 'Restoring...' : 'Confirm Rollback'}
        danger
      />
    </PageWrapper>
  )
}
