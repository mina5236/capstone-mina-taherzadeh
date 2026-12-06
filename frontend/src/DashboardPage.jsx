import { useEffect, useState } from 'react'
import './DashboardPage.css'
import { API } from './config.js'

function EmptyStateCard({ icon, text }) {
  return (
    <div className="empty-state-card">
      <span className="empty-state-icon">{icon}</span>
      <p>{text}</p>
    </div>
  )
}

function getEventTime(date) {
  const timestamp = new Date(date.includes('T') ? date : date.replace(' ', 'T')).getTime()
  return Number.isNaN(timestamp) ? null : timestamp
}

function DashboardPage({ user, onLogout, onNavigate }) {
  const [events, setEvents] = useState([])
  const [now] = useState(() => Date.now())
  const [clubs, setClubs] = useState([])

  useEffect(() => {
    fetch(`${API}/events`, { headers: { Authorization: `Bearer ${user.sessionToken}` } })
      .then((res) => {
        if (res.status === 401) onLogout()
        return res.ok ? res.json() : { events: [] }
      })
      .then((data) => setEvents(data.events || []))
      .catch(() => {})
  }, [user.id, user.sessionToken, onLogout])

  // Clubs shown in the Popular Clubs section: the same list as Browse Clubs.
  useEffect(() => {
    fetch(`${API}/clubs`, { headers: { Authorization: `Bearer ${user.sessionToken}` } })
      .then((res) => (res.ok ? res.json() : { clubs: [] }))
      .then((data) => setClubs(data.clubs || []))
      .catch(() => {})
  }, [user.id, user.sessionToken])

  const timedEvents = events
    .map((event) => ({ event, time: getEventTime(event.date) }))
    .filter(({ time }) => time !== null)
  const upcomingEvents = [
    ...timedEvents
      .filter(({ time }) => time >= now)
      .sort((a, b) => a.time - b.time),
    ...timedEvents
      .filter(({ time }) => time < now)
      .sort((a, b) => b.time - a.time)
  ]
    .slice(0, 2)
    .map(({ event }) => event)
  const registeredEvents = events.filter((item) => item.isRegistered)
  const popularClubs = [...clubs].sort((a, b) => b.eventCount - a.eventCount).slice(0, 2)
  const stats = { eventsJoined: registeredEvents.length, activeClubs: clubs.length, hoursActive: 0 }

  const [openMenu, setOpenMenu] = useState(null)
    // Escape closes an open menu.
  useEffect(() => {
    if (!openMenu) return undefined

    const closeOnEscape = (e) => {
      if (e.key === 'Escape') setOpenMenu(null)
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [openMenu])
  const [searchText, setSearchText] = useState('')

  // F6.1: pressing Enter opens the Events page with the search already applied.
  const handleSearch = (e) => {
    e.preventDefault()
    onNavigate('events', null, searchText.trim())
  }

  const toggleMenu = (menu) => {
    setOpenMenu((current) => (current === menu ? null : menu))
  }

  const firstName = user?.fullName?.split(' ')[0] || 'there'

  return (
    <div className="dashboard-shell">
      <header className="dashboard-header">
        <div className="dashboard-brand">
          <span className="dashboard-logo" aria-hidden="true">🎪</span>
          <div>
            <p className="dashboard-brand-name">Campus Connect</p>
            <p className="dashboard-brand-tag">Find Your Community</p>
          </div>
        </div>

        <div className="dashboard-header-actions">
          <div className="dropdown-wrapper">
            <button
              type="button"
              className="dashboard-door"
              aria-label="Account"
              aria-expanded={openMenu === 'account'}
              aria-haspopup="true"
              onClick={() => toggleMenu('account')}
            >
              🚪
            </button>

            {openMenu === 'account' && (
              <div className="dropdown-panel">
                <button type="button" className="dropdown-item" onClick={onLogout}>
                  🚪 Log Out
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="dashboard-body">
        <section className="dashboard-greeting">
          <h1>Hey, {firstName}! 👋</h1>
          <p>✨ Ready for some fun today? ✨</p>
        </section>

        <form className="dashboard-search" onSubmit={handleSearch} role="search">
          <span className="search-icon" aria-hidden="true">🔍</span>
          <input
            type="text"
            placeholder="Search events or clubs..."
            aria-label="Search"
            maxLength={100}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
          />
        </form>

        <section className="dashboard-stats">
          <div className="stat-card stat-pink">
            <span className="stat-icon" aria-hidden="true">📅</span>
            <p className="stat-label">Events Joined</p>
            <p className="stat-value">{stats.eventsJoined}</p>
          </div>
          <div className="stat-card stat-purple">
            <span className="stat-icon" aria-hidden="true">👥</span>
            <p className="stat-label">Active Clubs</p>
            <p className="stat-value">{stats.activeClubs}</p>
          </div>
          <div className="stat-card stat-yellow">
            <span className="stat-icon" aria-hidden="true">⚡</span>
            <p className="stat-label">Hours Active</p>
            <p className="stat-value">{stats.hoursActive}</p>
          </div>
        </section>

        <section className="dashboard-section">
          <div className="section-heading">
            <h2>🎪 Upcoming Events</h2>
            <a href="#" className="section-link" onClick={(event) => {
                event.preventDefault()
                onNavigate('events')
              }}>View All →</a>
          </div>

          {upcomingEvents.length === 0 ? (
            <EmptyStateCard icon="📅" text="No upcoming events" />
          ) : (
            <div className="events-grid">
              {upcomingEvents.map((event) => (
                <button
                  type="button"
                  className="event-card"
                  key={event.id}
                  onClick={() => onNavigate('eventDetails', event.id)}
                >
                  <strong>{event.title}</strong>
                  <p>📅 {event.date}</p>
                  <p>🏛️ {event.clubName} · 📍 {event.location}</p>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="dashboard-section">
          <div className="section-heading">
            <h2>⭐ Popular Clubs</h2>
            <a href="#" className="section-link" onClick={(event) => {
                event.preventDefault()
                onNavigate('clubs')
              }}>Explore All →</a>
          </div>

          {popularClubs.length === 0 ? (
            <EmptyStateCard icon="👥" text="No active clubs yet" />
          ) : (
              <div className="events-grid">
                {popularClubs.map((club) => (
                  <button
                    type="button"
                    className="event-card"
                    key={club.id}
                    onClick={() => onNavigate('clubs')}
                  >
                    <strong>{club.name}</strong>
                    <p>🎪 {club.eventCount} {club.eventCount === 1 ? 'event' : 'events'}</p>
                    <p>{(club.description || '').slice(0, 70)}{(club.description || '').length > 70 ? '…' : ''}</p>
                  </button>
                ))}
            </div>
          )}
        </section>
      </main>

      <div className="fab-wrapper">
        {openMenu === 'quickActions' && (
          <div className="dropdown-panel fab-menu">
            <button type="button" className="dropdown-item" onClick={() => onNavigate('profile')}>
              👤 My Profile &amp; Settings
            </button>
            <button type="button" className="dropdown-item" onClick={() => onNavigate('myEvents')}>
              🎉 My Registered Events
            </button>
                        <button type="button" className="dropdown-item" onClick={() => onNavigate('savedEvents')}>
              ⭐ My Wish List
            </button>
            <button type="button" className="dropdown-item" onClick={() => onNavigate('clubs')}>
              🏛️ Browse Clubs
            </button>
            {user.role !== 'platform_admin' && (
              <button type="button" className="dropdown-item" onClick={() => onNavigate('clubRequest')}>
                🎪 Request a New Club
              </button>
            )}
            
            {user.role === 'club_admin' && (
              <button type="button" className="dropdown-item" onClick={() => onNavigate('manageEvents')}>
                🎪 Manage My Events
              </button>
            )}
            {user.role === 'platform_admin' && (
              <button type="button" className="dropdown-item" onClick={() => onNavigate('adminDashboard')}>
                🛡️ Admin Panel
              </button>
            )}
          </div>
        )}
        <button
          type="button"
          className="fab-button"
          aria-label="Quick actions"
          aria-expanded={openMenu === 'quickActions'}
          aria-haspopup="true"
          onClick={() => toggleMenu('quickActions')}
        >
          +
        </button>
      </div>
    </div>
  )
}

export default DashboardPage
