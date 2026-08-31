import { useState, useEffect, useCallback } from 'react'
import { useJarvis } from '../context/JarvisContext'
import { useApi } from '../hooks/useApi'
import PageWrapper from '../components/layout/PageWrapper'
import Card from '../components/shared/Card'
import ConfirmModal from '../components/shared/ConfirmModal'
import EmptyState from '../components/shared/EmptyState'

/* ============================================================
   Skills Page — Generically renders all self-generated skills.
   No hardcoded skill names. Cards auto-update via WebSocket.
   ============================================================ */

export default function Skills() {
  const { skills, dispatch } = useJarvis()
  const { get, patch, del } = useApi()
  const [loading, setLoading] = useState(true)
  const [viewCode, setViewCode] = useState(null)     // { name, code }
  const [deleteTarget, setDeleteTarget] = useState(null) // skill to delete

  // Lazy-load syntax highlighter
  const [SyntaxHighlighter, setSyntaxHighlighter] = useState(null)
  const [syntaxStyle, setSyntaxStyle] = useState(null)

  useEffect(() => {
    // Dynamic import to avoid blocking initial load
    Promise.all([
      import('react-syntax-highlighter').then(m => m.Prism || m.default?.Prism),
      import('react-syntax-highlighter/dist/esm/styles/prism/vsc-dark-plus').then(m => m.default),
    ]).then(([Highlighter, style]) => {
      setSyntaxHighlighter(() => Highlighter)
      setSyntaxStyle(style)
    }).catch(() => {
      console.warn('Syntax highlighter failed to load')
    })
  }, [])

  // Fetch skills
  useEffect(() => {
    get('/skills').then(data => {
      const skillList = Array.isArray(data) ? data : data?.skills || []
      dispatch({ type: 'SET_SKILLS', payload: skillList })
    }).catch(() => {}).finally(() => setLoading(false))
  }, [])

  // View code
  const handleViewCode = async (skill) => {
    try {
      const data = await get(`/skills/${skill.name}/code`)
      setViewCode({ name: skill.name, code: data?.code || '# No code available' })
    } catch {
      setViewCode({ name: skill.name, code: '# Failed to load code' })
    }
  }

  // Toggle enable/disable
  const handleToggle = async (skill) => {
    const newStatus = skill.status === 'active' ? 'disabled' : 'active'
    try {
      await patch(`/skills/${skill.name}/toggle`, { status: newStatus })
      dispatch({
        type: 'UPDATE_SKILL',
        payload: { id: skill.id, status: newStatus },
      })
    } catch (err) {
      console.error('Failed to toggle skill:', err)
    }
  }

  // Delete skill
  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await del(`/skills/${deleteTarget.name}`)
      dispatch({ type: 'REMOVE_SKILL', payload: deleteTarget.id })
    } catch (err) {
      console.error('Failed to delete skill:', err)
    } finally {
      setDeleteTarget(null)
    }
  }

  const formatDate = (dateStr) => {
    if (!dateStr) return '–'
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
    })
  }

  if (loading) {
    return (
      <PageWrapper title="Skills" subtitle="Self-generated capabilities">
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-jarvis-cyan/30 border-t-jarvis-cyan rounded-full animate-spin" />
        </div>
      </PageWrapper>
    )
  }

  return (
    <PageWrapper title="Skills" subtitle="Self-generated capabilities — created by JARVIS via voice commands">

      {skills.length === 0 ? (
        <EmptyState
          icon="⬢"
          title="No Skills Yet"
          message='Ask JARVIS to "add a new skill" via voice or text, and generated skills will appear here automatically.'
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {skills.map((skill) => (
            <Card
              key={skill.id || skill.name}
              title={skill.name}
              subtitle={skill.description}
              status={skill.status === 'active' ? 'active' : 'disabled'}
              icon="⬢"
              actions={
                <>
                  <button
                    onClick={() => handleViewCode(skill)}
                    className="btn-ghost text-xs flex-1"
                  >
                    View Code
                  </button>
                  <button
                    onClick={() => handleToggle(skill)}
                    className={`text-xs flex-1 ${
                      skill.status === 'active' ? 'btn-ghost' : 'btn-primary'
                    }`}
                  >
                    {skill.status === 'active' ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    onClick={() => setDeleteTarget(skill)}
                    className="btn-danger text-xs"
                  >
                    ✕
                  </button>
                </>
              }
            >
              <div className="flex items-center gap-3 text-[11px] text-jarvis-text-dim mt-1">
                <span>v{skill.version || 1}</span>
                <span>·</span>
                <span>Added {formatDate(skill.date_added)}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* View Code Modal */}
      {viewCode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setViewCode(null)}
        >
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
          <div className="relative bg-jarvis-bg-card border border-jarvis-border rounded-xl
                        w-full max-w-3xl max-h-[80vh] flex flex-col animate-slide-up shadow-2xl">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-jarvis-border">
              <div>
                <h3 className="font-orbitron text-sm font-bold text-jarvis-cyan">{viewCode.name}</h3>
                <p className="text-xs text-jarvis-text-dim mt-0.5">Generated skill source code</p>
              </div>
              <button
                onClick={() => setViewCode(null)}
                className="w-8 h-8 rounded-lg bg-jarvis-bg-hover border border-jarvis-border
                         flex items-center justify-center text-jarvis-text-secondary
                         hover:text-jarvis-text-primary hover:border-jarvis-text-dim transition-all"
              >
                ✕
              </button>
            </div>
            {/* Code */}
            <div className="flex-1 overflow-auto p-4">
              {SyntaxHighlighter && syntaxStyle ? (
                <SyntaxHighlighter
                  language="python"
                  style={syntaxStyle}
                  customStyle={{
                    background: 'transparent',
                    padding: 0,
                    margin: 0,
                    fontSize: '13px',
                  }}
                  showLineNumbers
                >
                  {viewCode.code}
                </SyntaxHighlighter>
              ) : (
                <pre className="text-xs text-jarvis-text-secondary font-mono whitespace-pre-wrap">
                  {viewCode.code}
                </pre>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmModal
        isOpen={!!deleteTarget}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Skill"
        message={`Are you sure you want to delete "${deleteTarget?.name}"? This generated code can be recreated by asking JARVIS via voice, but the current version will be permanently removed.`}
        confirmLabel="Delete Skill"
        danger
      />
    </PageWrapper>
  )
}
