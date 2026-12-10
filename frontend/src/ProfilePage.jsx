import { useEffect, useState } from 'react'
import './ProfilePage.css'
import { API } from './config.js'

//Holds profile, clubs, events, points, the edit form, and messages
function ProfilePage({ user, onBack, onLogout , onProfileUpdated }) {
  const [profile, setProfile] = useState(null)
  const [clubs, setClubs] = useState([])
  const [events, setEvents] = useState([])
  const [cancellingId, setCancellingId] = useState(null)
  const [eventMessage, setEventMessage] = useState({ text: '', type: '' })
  const [points, setPoints] = useState(0)
  const [error, setError] = useState('')
  const [logoDrafts, setLogoDrafts] = useState({})
  const [savingLogoId, setSavingLogoId] = useState(null)
  const [logoMessage, setLogoMessage] = useState({ text: '', type: '' })

  const [isEditing, setIsEditing] = useState(false)
  const [form, setForm] = useState({ fullName: '', email: '', password: '' })
  const [formMessage, setFormMessage] = useState('')
  const [formMessageType, setFormMessageType] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const response = await fetch(`${API}/profile/${user.id}` , {
          headers: { Authorization: `Bearer ${user.sessionToken}` }
        })
        const data = await response.json()

        if (response.status === 401) {
          onLogout()
          return
        }

        if (!response.ok) {
          throw new Error(data.message || 'Failed to load profile.')
        }

        setProfile(data.user)
        setClubs(data.clubs)
        setEvents(data.events)
        setPoints(data.points)
        setForm({ fullName: data.user.fullName, email: data.user.email, password: '' })
      } catch (err) {
        setError(err.message)
      }
    }

    loadProfile()
  }, [user.id])

  const handleFormChange = (event) => {
    const { name, value } = event.target
    setForm((prev) => ({ ...prev, [name]: value }))
  }

  const handleSaveSettings = async (event) => {
    event.preventDefault()
    if (submitting) return
    setFormMessage('')
    setFormMessageType('')

    if (!/^\p{L}+(?: \p{L}+)*$/u.test(form.fullName.trim())) {
      setFormMessageType('error')
      setFormMessage('Full name can only contain letters and spaces.')
      return
    }

    const payload = { fullName: form.fullName, email: form.email }
    if (form.password) {
      payload.password = form.password
    }

    setSubmitting(true)
    try {
      const response = await fetch(`${API}/profile/${user.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' , 
           Authorization: `Bearer ${user.sessionToken}`},
        body: JSON.stringify(payload)
      })

      const data = await response.json()

      if (response.status === 401) {
          onLogout()
          return
        }

      if (!response.ok) {
        throw new Error(data.message || 'Failed to update profile.')
      }

      setProfile(data.user)
      onProfileUpdated?.(data.user)
      setForm((prev) => ({ ...prev, password: '' }))
      setFormMessageType('success')
      setFormMessage('Profile updated successfully!')
    } catch (err) {
      setFormMessageType('error')
      setFormMessage(err.message)
    }
    finally { setSubmitting(false) }
  }

  const handleCancelRegistration = async (eventId) => {
  if (cancellingId !== null) return

  setCancellingId(eventId)
  setEventMessage({ text: '', type: '' })

  try {
    const response = await fetch(`${API}/events/${eventId}/register`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${user.sessionToken}` }
    })
    const data = await response.json()

    if (response.status === 401) {
      onLogout()
      return
    }

    if (!response.ok) {
      throw new Error(data.message || 'Failed to cancel registration.')
    }

    setEvents((prev) => prev.filter((item) => item.id !== eventId))
    setEventMessage({ text: data.message, type: 'success' })
  } catch (err) {
    setEventMessage({ text: err.message, type: 'error' })
  } finally {
    setCancellingId(null)
  }
}
  const handleSaveLogo = async (clubId) => {
    if (savingLogoId !== null) return

    setSavingLogoId(clubId)
    setLogoMessage({ text: '', type: '' })

    try {
      const response = await fetch(`${API}/club-admin/clubs/${clubId}/logo`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${user.sessionToken}` },
        body: JSON.stringify({ logoUrl: (logoDrafts[clubId] ?? '').trim() })
      })
      const data = await response.json()

      if (response.status === 401) {
        onLogout()
        return
      }

      if (!response.ok) {
        throw new Error(data.message || 'Failed to save the logo.')
      }

      setClubs((prev) => prev.map((club) => (club.id === clubId ? { ...club, logoUrl: data.logoUrl } : club)))
      setLogoMessage({ text: data.message, type: 'success' })
    } catch (err) {
      setLogoMessage({ text: err.message, type: 'error' })
    } finally {
      setSavingLogoId(null)
    }
}
  if (error) {
    return (
      <main id="main" tabIndex={-1} className="profile-shell">
        <p className="form-message error" role="alert">{error}</p>
        <button type="button" className="secondary-btn" onClick={onBack}>
          ← Back to Dashboard
        </button>
      </main>
    )
  }

  if (!profile) {
    return null
  }

  return (
    <main id="main" tabIndex={-1} className="profile-shell">
      <header className="profile-banner">
        <button type="button" className="profile-back-btn" onClick={onBack} aria-label="Back to dashboard">
          ←
        </button>

        <div className="profile-avatar">
          <span aria-hidden="true">🧑‍🎓</span>
          <span className="profile-avatar-edit" aria-hidden="true">✏️</span>
        </div>

        <h1>{profile.fullName}</h1>
        <p className="profile-student-id">🆔 Student ID: {profile.studentId}</p>

        <div className="profile-stat-pills">
          <div className="profile-stat-pill">
            <span>🎉 Events</span>
            <strong>{events.length}</strong>
          </div>
          {clubs.length > 0 && (
          <div className="profile-stat-pill">
            <span>🏛️ Clubs</span>
            <strong>{clubs.length}</strong>
          </div>
          )}
          <div className="profile-stat-pill">
            <span>⭐ Points</span>
            <strong>{points}</strong>
          </div>
        </div>
      </header>

      <div className="profile-body">
        <section className="profile-card">
          <h2>📇 Account Information</h2>
          <div className="profile-info-row">
            <span className="profile-info-icon icon-pink">✉️</span>
            <div>
              <p className="profile-info-label">Email</p>
              <p className="profile-info-value">{profile.email}</p>
            </div>
          </div>
        </section>

        {clubs.length > 0 && (
        <section className="profile-card">
          <h2>🏛️ My Club</h2>
          {logoMessage.text && (
            <p className={`form-message ${logoMessage.type}`} role={logoMessage.type === 'error' ? 'alert' : 'status'}>
              {logoMessage.text}
            </p>
          )}
          {clubs.map((club) => (
            <div className="profile-info-row" key={club.id}>
              {club.logoUrl && /^https?:\/\//.test(club.logoUrl) ? (
                <img className="profile-club-logo" src={club.logoUrl} alt={`${club.name} logo`} />
              ) : (
                <span className="profile-info-icon" aria-hidden="true">🏛️</span>
              )}
              <div>
                <p className="profile-info-value">{club.name}</p>
                {club.description && <p className="profile-info-label">{club.description}</p>}
                <p className="profile-info-label">⭐ Club organizer</p>
                <label className="field-group" htmlFor={`logo-${club.id}`}>
                  <span className="field-label">🖼️ Logo link</span>
                  <div className="input-shell">
                    <input
                      id={`logo-${club.id}`}
                      type="url"
                      placeholder="https://..."
                      value={logoDrafts[club.id] ?? club.logoUrl ?? ''}
                      onChange={(e) => setLogoDrafts((prev) => ({ ...prev, [club.id]: e.target.value }))}
                    />
                  </div>
                </label>
                <button
                  type="button"
                  className="secondary-btn"
                  disabled={savingLogoId === club.id}
                  onClick={() => handleSaveLogo(club.id)}
                >
                  {savingLogoId === club.id ? 'Saving...' : 'Save logo'}
                </button>
              </div>
            </div>
          ))}
        </section>
        )}

        <section className="profile-card">
          <h2>🎉 My Events</h2>
          {eventMessage.text && <p className={`form-message ${eventMessage.type}`} role={eventMessage.type === 'error' ? 'alert' : 'status'}>{eventMessage.text}</p>}
          {events.length === 0 ? (
            <div className="profile-empty-state">
              <span aria-hidden="true">🎉</span>
              <p>You haven't registered for any events yet</p>
            </div>
          ) : (
            events.map((event) => (
              <div className="profile-info-row" key={event.id}>
                <span className="profile-info-icon">🎉</span>
                <div>
                  <p className="profile-info-value">{event.title}</p>
                  <p className="profile-info-label">📅 {event.date}</p>
                  <p className="profile-info-label">🏛️ {event.clubName} · 📍 {event.location}</p>
                </div>
                <button
                  type="button"
                  className="secondary-btn"
                  disabled={cancellingId === event.id}
                  onClick={() => handleCancelRegistration(event.id)}>
                  {cancellingId === event.id ? 'Cancelling...' : 'Cancel'}
                </button>
              </div>
            ))
          )}
        </section>

        <button
          type="button"
          className="profile-action-row"
          onClick={() => setIsEditing((visible) => !visible)}
        >
          <span className="profile-info-icon icon-purple">⚙️</span>
          <span className="profile-action-label">Account Settings</span>
        </button>

        {isEditing && (
          <section className="profile-card">
            <form className="profile-settings-form" onSubmit={handleSaveSettings}>
              <label className="field-group" htmlFor="fullName">
                <span className="field-label">✦ Full Name</span>
                <div className="input-shell">
                  <input id="fullName" name="fullName" type="text" value={form.fullName} onChange={handleFormChange} />
                </div>
              </label>

              <label className="field-group" htmlFor="email">
                <span className="field-label">✉️ Email</span>
                <div className="input-shell">
                  <input id="email" name="email" type="email" value={form.email} onChange={handleFormChange} />
                </div>
              </label>

              <label className="field-group" htmlFor="password">
                <span className="field-label">🔒 New Password</span>
                <div className="input-shell">
                  <input
                    id="password"
                    name="password"
                    type="password"
                    value={form.password}
                    onChange={handleFormChange}
                    placeholder="Leave blank to keep current password"
                  />
                </div>
              </label>

              {formMessage && <p className={`form-message ${formMessageType}`}>{formMessage}</p>}

              <button type="submit" className="primary-btn" disabled={submitting}>
                {submitting ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          </section>
        )}

        <button type="button" className="profile-action-row" onClick={onLogout}>
          <span className="profile-info-icon icon-red">🚪</span>
          <span className="profile-action-label profile-action-danger">Sign Out</span>
        </button>
      </div>
    </main>
  )
}

export default ProfilePage
