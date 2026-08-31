import { useState, useEffect } from 'react'
import { useJarvis } from '../context/JarvisContext'
import { useApi } from '../hooks/useApi'
import PageWrapper from '../components/layout/PageWrapper'
import ConfirmModal from '../components/shared/ConfirmModal'

/* ============================================================
   Personality Page — View JARVIS base character + learned user profile.
   Editable, resettable, live-updates via WebSocket.
   ============================================================ */

export default function Personality() {
  const { personality, dispatch } = useJarvis()
  const { get, post, put } = useApi()
  const [loading, setLoading] = useState(true)
  const [editMode, setEditMode] = useState(false)
  const [profileEdits, setProfileEdits] = useState({})
  const [showResetConfirm, setShowResetConfirm] = useState(false)
  const [saving, setSaving] = useState(false)

  const core = personality.core
  const profile = personality.profile

  // Fetch personality data
  useEffect(() => {
    Promise.all([
      get('/personality').catch(() => null),
    ]).then(([data]) => {
      if (data) {
        dispatch({
          type: 'SET_PERSONALITY',
          payload: {
            core: data.core_personality || data.core || null,
            profile: data.learned_profile || data.profile || null,
          },
        })
      }
    }).finally(() => setLoading(false))
  }, [])

  // Enter edit mode
  const handleEdit = () => {
    setEditMode(true)
    setProfileEdits({
      preferred_language_mix: profile?.preferred_language_mix || '',
      user_tone_style: profile?.user_tone_style || '',
      topics_that_annoy_user: (profile?.topics_that_annoy_user || []).join(', '),
      topics_user_enjoys: (profile?.topics_user_enjoys || []).join(', '),
      custom_instructions: (profile?.custom_instructions || []).join('\n'),
    })
  }

  // Save profile edits
  const handleSave = async () => {
    setSaving(true)
    try {
      const updates = {
        preferred_language_mix: profileEdits.preferred_language_mix,
        user_tone_style: profileEdits.user_tone_style,
        topics_that_annoy_user: profileEdits.topics_that_annoy_user
          .split(',').map(s => s.trim()).filter(Boolean),
        topics_user_enjoys: profileEdits.topics_user_enjoys
          .split(',').map(s => s.trim()).filter(Boolean),
        custom_instructions: profileEdits.custom_instructions
          .split('\n').map(s => s.trim()).filter(Boolean),
      }
      await put('/personality/profile', updates)
      dispatch({ type: 'SET_PERSONALITY', payload: { profile: { ...profile, ...updates } } })
      setEditMode(false)
    } catch (err) {
      console.error('Failed to save profile:', err)
    } finally {
      setSaving(false)
    }
  }

  // Reset profile
  const handleReset = async () => {
    try {
      await post('/personality/reset')
      dispatch({
        type: 'SET_PERSONALITY',
        payload: {
          profile: {
            preferred_language_mix: 'English (adaptable)',
            user_tone_style: 'not yet learned',
            topics_that_annoy_user: [],
            topics_user_enjoys: [],
            custom_instructions: [],
            interaction_count: 0,
          },
        },
      })
    } catch (err) {
      console.error('Failed to reset profile:', err)
    } finally {
      setShowResetConfirm(false)
    }
  }

  if (loading) {
    return (
      <PageWrapper title="Personality" subtitle="JARVIS character & learned preferences">
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-jarvis-cyan/30 border-t-jarvis-cyan rounded-full animate-spin" />
        </div>
      </PageWrapper>
    )
  }

  return (
    <PageWrapper title="Personality" subtitle="JARVIS base character & what it has learned about you">
      <div className="max-w-2xl space-y-6">

        {/* Base Character */}
        <section className="card-glow p-5">
          <h2 className="font-orbitron text-sm font-bold text-jarvis-cyan mb-4 flex items-center gap-2">
            <span>◑</span> Base Character
          </h2>

          {core ? (
            <div className="space-y-4">
              <div>
                <label className="text-xs text-jarvis-text-dim font-inter uppercase tracking-wider">Name</label>
                <p className="text-sm text-jarvis-text-primary font-rajdhani mt-0.5">{core.name || 'JARVIS'}</p>
              </div>
              <div>
                <label className="text-xs text-jarvis-text-dim font-inter uppercase tracking-wider">Tone</label>
                <p className="text-sm text-jarvis-text-primary font-rajdhani mt-0.5">{core.tone}</p>
              </div>
              <div>
                <label className="text-xs text-jarvis-text-dim font-inter uppercase tracking-wider">Formality</label>
                <p className="text-sm text-jarvis-text-primary font-rajdhani mt-0.5">{core.formality}</p>
              </div>
              {core.speaking_rules?.length > 0 && (
                <div>
                  <label className="text-xs text-jarvis-text-dim font-inter uppercase tracking-wider">Speaking Rules</label>
                  <ul className="mt-1 space-y-1">
                    {core.speaking_rules.map((rule, i) => (
                      <li key={i} className="text-sm text-jarvis-text-secondary font-inter flex items-start gap-2">
                        <span className="text-jarvis-cyan text-xs mt-1">▸</span>
                        {rule}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-jarvis-text-dim font-inter">
              Personality core not loaded. Check the backend connection.
            </p>
          )}
        </section>

        {/* Learned About You */}
        <section className="card-glow p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-orbitron text-sm font-bold text-jarvis-cyan flex items-center gap-2">
              <span>◐</span> Learned About You
            </h2>
            <div className="flex items-center gap-2">
              {!editMode && (
                <button onClick={handleEdit} className="btn-ghost text-xs">
                  Edit
                </button>
              )}
              <button
                onClick={() => setShowResetConfirm(true)}
                className="btn-danger text-xs"
              >
                Reset
              </button>
            </div>
          </div>

          {editMode ? (
            <div className="space-y-4">
              <div>
                <label className="block text-xs text-jarvis-text-secondary mb-1 font-inter">
                  Preferred Language
                </label>
                <input
                  type="text"
                  value={profileEdits.preferred_language_mix}
                  onChange={(e) => setProfileEdits(p => ({ ...p, preferred_language_mix: e.target.value }))}
                  className="input-glow w-full text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-jarvis-text-secondary mb-1 font-inter">
                  Your Tone Style
                </label>
                <input
                  type="text"
                  value={profileEdits.user_tone_style}
                  onChange={(e) => setProfileEdits(p => ({ ...p, user_tone_style: e.target.value }))}
                  className="input-glow w-full text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-jarvis-text-secondary mb-1 font-inter">
                  Topics That Annoy You (comma-separated)
                </label>
                <input
                  type="text"
                  value={profileEdits.topics_that_annoy_user}
                  onChange={(e) => setProfileEdits(p => ({ ...p, topics_that_annoy_user: e.target.value }))}
                  className="input-glow w-full text-sm"
                  placeholder="e.g., politics, unsolicited advice"
                />
              </div>
              <div>
                <label className="block text-xs text-jarvis-text-secondary mb-1 font-inter">
                  Topics You Enjoy (comma-separated)
                </label>
                <input
                  type="text"
                  value={profileEdits.topics_user_enjoys}
                  onChange={(e) => setProfileEdits(p => ({ ...p, topics_user_enjoys: e.target.value }))}
                  className="input-glow w-full text-sm"
                  placeholder="e.g., tech, space, gaming"
                />
              </div>
              <div>
                <label className="block text-xs text-jarvis-text-secondary mb-1 font-inter">
                  Custom Instructions (one per line)
                </label>
                <textarea
                  value={profileEdits.custom_instructions}
                  onChange={(e) => setProfileEdits(p => ({ ...p, custom_instructions: e.target.value }))}
                  className="input-glow w-full text-sm h-20 resize-y"
                  placeholder="e.g., talk more formally&#10;don't use emoji"
                />
              </div>

              <div className="flex gap-3">
                <button onClick={() => setEditMode(false)} className="btn-ghost text-sm flex-1">
                  Cancel
                </button>
                <button onClick={handleSave} disabled={saving} className="btn-primary text-sm flex-1">
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          ) : profile ? (
            <div className="space-y-3">
              <ProfileField label="Preferred Language" value={profile.preferred_language_mix} />
              <ProfileField label="Your Tone Style" value={profile.user_tone_style} />
              <ProfileField label="Topics That Annoy You" value={profile.topics_that_annoy_user} list />
              <ProfileField label="Topics You Enjoy" value={profile.topics_user_enjoys} list />
              <ProfileField label="What Makes You Happy With JARVIS" value={profile.things_that_make_user_happy_with_JARVIS_responses} list />
              <ProfileField label="What You Dislike" value={profile.things_user_dislikes_about_JARVIS_responses} list />
              <ProfileField label="Custom Instructions" value={profile.custom_instructions} list />

              <div className="pt-2 flex items-center gap-4 text-[11px] text-jarvis-text-dim font-inter">
                <span>Interactions: {profile.interaction_count || 0}</span>
                <span>·</span>
                <span>Last updated: {profile.last_updated || '–'}</span>
              </div>
            </div>
          ) : (
            <p className="text-sm text-jarvis-text-dim font-inter">
              No learned profile yet. JARVIS will learn your preferences over time.
            </p>
          )}
        </section>
      </div>

      {/* Reset Confirmation */}
      <ConfirmModal
        isOpen={showResetConfirm}
        onCancel={() => setShowResetConfirm(false)}
        onConfirm={handleReset}
        title="Reset Learned Profile"
        message="This will erase everything JARVIS has learned about your preferences. The base character will remain unchanged. A backup will be saved before resetting."
        confirmLabel="Reset Profile"
        danger
      />
    </PageWrapper>
  )
}

/* ---- Helper: Profile Field Display ---- */
function ProfileField({ label, value, list = false }) {
  if (list) {
    const items = Array.isArray(value) ? value : []
    return (
      <div>
        <label className="text-xs text-jarvis-text-dim font-inter uppercase tracking-wider">{label}</label>
        {items.length > 0 ? (
          <div className="flex flex-wrap gap-1.5 mt-1">
            {items.map((item, i) => (
              <span key={i} className="text-xs bg-jarvis-bg border border-jarvis-border rounded-md
                                     px-2 py-1 text-jarvis-text-secondary font-inter">
                {item}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-sm text-jarvis-text-dim font-inter mt-0.5 italic">Not yet learned</p>
        )}
      </div>
    )
  }

  return (
    <div>
      <label className="text-xs text-jarvis-text-dim font-inter uppercase tracking-wider">{label}</label>
      <p className={`text-sm font-rajdhani mt-0.5 ${
        value && value !== 'not yet learned'
          ? 'text-jarvis-text-primary'
          : 'text-jarvis-text-dim italic'
      }`}>
        {value || 'Not yet learned'}
      </p>
    </div>
  )
}
