import { useState, useEffect } from 'react'
import { useJarvis } from '../context/JarvisContext'
import { useApi } from '../hooks/useApi'
import PageWrapper from '../components/layout/PageWrapper'
import Card from '../components/shared/Card'
import ConfirmModal from '../components/shared/ConfirmModal'
import EmptyState from '../components/shared/EmptyState'

/* ============================================================
   Connectors Page — Manages all external service connectors.
   Cards auto-update via WebSocket `connector_updated` events.
   ============================================================ */

export default function Connectors() {
  const { connectors, dispatch } = useJarvis()
  const { get, post, del } = useApi()
  const [loading, setLoading] = useState(true)
  const [editTarget, setEditTarget] = useState(null)   // connector being edited
  const [disconnectTarget, setDisconnectTarget] = useState(null) // confirm disconnect
  const [formData, setFormData] = useState({})
  const [saving, setSaving] = useState(false)
  const [availableConnectors, setAvailableConnectors] = useState([])
  const [showAddMenu, setShowAddMenu] = useState(false)

  // Fetch connectors
  useEffect(() => {
    get('/connectors').then(data => {
      const list = Array.isArray(data) ? data : data?.connectors || []
      dispatch({ type: 'SET_CONNECTORS', payload: list })
    }).catch(() => {}).finally(() => setLoading(false))
  }, [])

  // Fetch available connector types
  useEffect(() => {
    get('/connectors/available').then(data => {
      setAvailableConnectors(Array.isArray(data) ? data : data?.available || [])
    }).catch(() => {
      // Provide defaults if endpoint doesn't exist yet
      setAvailableConnectors([
        { type: 'weather', name: 'Weather', fields: ['api_key'] },
        { type: 'web_search', name: 'Web Search', fields: [] },
        { type: 'github', name: 'GitHub', fields: ['api_key'] },
        { type: 'gmail', name: 'Gmail', fields: ['client_id', 'client_secret'] },
      ])
    })
  }, [])

  // Open edit form
  const handleEdit = (connector) => {
    setEditTarget(connector)
    setFormData({ api_key: '' }) // Don't pre-fill secrets
  }

  // Save connector config
  const handleSave = async () => {
    if (!editTarget) return
    setSaving(true)
    try {
      await post(`/connectors/${editTarget.name}/configure`, formData)
      dispatch({
        type: 'UPDATE_CONNECTOR',
        payload: { id: editTarget.id, status: 'connected', has_api_key: true },
      })
      setEditTarget(null)
      setFormData({})
    } catch (err) {
      console.error('Failed to save connector:', err)
    } finally {
      setSaving(false)
    }
  }

  // Disconnect
  const handleDisconnect = async () => {
    if (!disconnectTarget) return
    try {
      await del(`/connectors/${disconnectTarget.name}/disconnect`)
      dispatch({
        type: 'UPDATE_CONNECTOR',
        payload: { id: disconnectTarget.id, status: 'disconnected', has_api_key: false },
      })
    } catch (err) {
      console.error('Failed to disconnect:', err)
    } finally {
      setDisconnectTarget(null)
    }
  }

  // Add new connector
  const handleAddConnector = async (connectorType) => {
    setShowAddMenu(false)
    setEditTarget({
      name: connectorType.type,
      display_name: connectorType.name,
      fields: connectorType.fields,
      isNew: true,
    })
    setFormData({})
  }

  if (loading) {
    return (
      <PageWrapper title="Connectors" subtitle="External service integrations">
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-jarvis-cyan/30 border-t-jarvis-cyan rounded-full animate-spin" />
        </div>
      </PageWrapper>
    )
  }

  return (
    <PageWrapper title="Connectors" subtitle="External service integrations — connect APIs and services">

      {/* Add Connector Button */}
      <div className="mb-6 relative">
        <button
          onClick={() => setShowAddMenu(!showAddMenu)}
          className="btn-primary text-sm flex items-center gap-2"
        >
          <span className="text-lg">+</span>
          Add Connector
        </button>

        {showAddMenu && (
          <div className="absolute top-12 left-0 bg-jarvis-bg-card border border-jarvis-border
                        rounded-xl shadow-xl py-2 w-56 z-10 animate-slide-up">
            {availableConnectors.map((conn) => {
              const alreadyAdded = connectors.some(c => c.name === conn.type)
              return (
                <button
                  key={conn.type}
                  onClick={() => !alreadyAdded && handleAddConnector(conn)}
                  disabled={alreadyAdded}
                  className={`w-full text-left px-4 py-2.5 text-sm flex items-center justify-between
                            transition-colors ${
                    alreadyAdded
                      ? 'text-jarvis-text-dim cursor-not-allowed'
                      : 'text-jarvis-text-secondary hover:bg-jarvis-bg-hover hover:text-jarvis-text-primary'
                  }`}
                >
                  <span>{conn.name}</span>
                  {alreadyAdded && (
                    <span className="text-[10px] text-jarvis-text-dim bg-jarvis-bg rounded px-2 py-0.5">
                      Added
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Connector Cards */}
      {connectors.length === 0 ? (
        <EmptyState
          icon="⬡"
          title="No Connectors"
          message="Add a connector to integrate external services like Weather, GitHub, or Gmail."
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {connectors.map((conn) => (
            <Card
              key={conn.id || conn.name}
              title={conn.display_name || conn.name}
              status={conn.status === 'connected' ? 'connected' : 'disconnected'}
              icon="⬡"
              actions={
                <>
                  <button onClick={() => handleEdit(conn)} className="btn-ghost text-xs flex-1">
                    {conn.has_api_key ? 'Edit Key' : 'Configure'}
                  </button>
                  {conn.status === 'connected' && (
                    <button
                      onClick={() => setDisconnectTarget(conn)}
                      className="btn-danger text-xs"
                    >
                      Disconnect
                    </button>
                  )}
                </>
              }
            >
              <div className="flex items-center gap-2 text-[11px] text-jarvis-text-dim mt-1">
                <span className={conn.has_api_key ? 'text-jarvis-green' : 'text-jarvis-text-dim'}>
                  {conn.has_api_key ? '🔑 Configured' : '⚠ No API key'}
                </span>
                {conn.last_tested && (
                  <>
                    <span>·</span>
                    <span>Tested {new Date(conn.last_tested).toLocaleDateString()}</span>
                  </>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Edit/Add Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          onClick={(e) => e.target === e.currentTarget && setEditTarget(null)}
        >
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
          <div className="relative bg-jarvis-bg-card border border-jarvis-border rounded-xl p-6
                        w-full max-w-md animate-slide-up shadow-2xl">
            <h3 className="font-orbitron text-sm font-bold text-jarvis-cyan mb-1">
              {editTarget.isNew ? 'Add' : 'Configure'} {editTarget.display_name || editTarget.name}
            </h3>
            <p className="text-xs text-jarvis-text-dim mb-4">
              Enter the credentials for this connector.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-jarvis-text-secondary mb-1 font-inter">
                  API Key
                </label>
                <input
                  type="password"
                  value={formData.api_key || ''}
                  onChange={(e) => setFormData(prev => ({ ...prev, api_key: e.target.value }))}
                  placeholder="Enter API key..."
                  className="input-glow w-full text-sm"
                />
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button onClick={() => setEditTarget(null)} className="btn-ghost text-sm flex-1">
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="btn-primary text-sm flex-1"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Disconnect Confirmation */}
      <ConfirmModal
        isOpen={!!disconnectTarget}
        onCancel={() => setDisconnectTarget(null)}
        onConfirm={handleDisconnect}
        title="Disconnect Connector"
        message={`Are you sure you want to disconnect "${disconnectTarget?.display_name || disconnectTarget?.name}"? This will remove the saved API credentials.`}
        confirmLabel="Disconnect"
        danger
      />
    </PageWrapper>
  )
}
