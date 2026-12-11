import { useEffect, useState } from 'react'
import './ProfilePage.css'
import { API } from './config.js'

// Event administration: the platform admin can see every event and remove one if needed.
function AdminEventsPage({ user, onBack, onLogout }) {
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState({ text: '', type: '' })
  const [removingId, setRemovingId] = useState(null)

  const authHeaders = { Authorization: `Bearer ${user.sessionToken}` }

  const loadEvents = async () => {
    try {
      const response = await fetch(`${API}/admin/events`, { headers: authHeaders })
      const data = await response.json()

      if (response.status === 401) {
        onLogout()
        return
      }

      if (!response.ok) {
        throw new Error(data.message || 'Failed to load events.')
      }

      setEvents(data.events)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadEvents()
  }, [user.id])

  const handleRemove = async (item) => {
    if (removingId !== null) return

    const warning =
      item.currentCount > 0
        ? `Remove "${item.title}"? ${item.currentCount} registered student(s) will lose their registration.`
        : `Remove "${item.title}"?`

    if (!window.confirm(warning)) return

    setRemovingId(item.id)
    setMessage({ text: '', type: '' })

    try {
      const response = await fetch(`${API}/admin/events/${item.id}`, {
        method: 'DELETE',
        headers: authHeaders
      })
      const data = await response.json()

      if (response.status === 401) {
        onLogout()
        return
      }

      if (!response.ok) {
        throw new Error(data.message || 'Something went wrong. Please try again.')
      }

      setMessage({ text: data.message, type: 'success' })
    } catch (err) {
      setMessage({ text: err.message, type: 'error' })
    } finally {
      await loadEvents()
      setRemovingId(null)
    }
  }

  if (error) {
    return (
      <main id="main" tabIndex={-1} className="profile-shell">
        <p className="form-message error" role="alert">{error}</p>
        <button type="button" className="secondary-btn" onClick={onBack}>
          ← Back
        </button>
      </main>
    )
  }

  if (loading) {
    return null
  }

  return (
    <main id="main" tabIndex={-1} className="profile-shell">
      <header className="profile-banner">
        <button type="button" className="profile-back-btn" onClick={onBack} aria-label="Back to admin dashboard">
          ←
        </button>
        <h1>Manage Events</h1>
      </header>

      <div className="profile-body">
        {message.text && (
          <p className={`form-message ${message.type}`} role={message.type === 'error' ? 'alert' : 'status'}>
            {message.text}
          </p>
        )}

        <section className="profile-card">
          <h2>🎪 All Events</h2>
          {events.length === 0 ? (
            <div className="profile-empty-state">
              <span aria-hidden="true">🎪</span>
              <p>No events yet</p>
            </div>
          ) : (
            events.map((item) => (
              <div className="profile-info-row" key={item.id}>
                <div>
                  <p className="profile-info-value">{item.title}</p>
                  <p className="profile-info-label">
                    📅 {item.date} · 🏛️ {item.clubName} · 📍 {item.location}
                  </p>
                  <p className="profile-info-label">
                    👥 {item.currentCount} / {item.maxCapacity} registered
                  </p>
                  <button
                    type="button"
                    className="secondary-btn"
                    disabled={removingId !== null}
                    onClick={() => handleRemove(item)}
                  >
                    {removingId === item.id ? 'Removing...' : 'Remove'}
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      </div>
    </main>
  )
}

export default AdminEventsPage