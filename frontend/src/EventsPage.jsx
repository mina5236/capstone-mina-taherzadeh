import { useEffect, useRef, useState } from 'react'
import './ProfilePage.css'
import { API } from './config.js'

// A response without page information (no ?page= was sent) counts as one single page.
const singlePage = (list) => ({ page: 1, totalPages: 1, totalEvents: list.length })
const MAX_RECENT = 5

// F6.1.7: recent searches stay in this browser only, one list per user.
function loadRecent(userId) {
  try {
    const saved = JSON.parse(localStorage.getItem(`recentSearches:${userId}`))
    return Array.isArray(saved) ? saved.filter((item) => typeof item === 'string').slice(0, MAX_RECENT) : []
  } catch {
    return []
  }
}

function saveRecent(userId, term) {
  const next = [term, ...loadRecent(userId).filter((item) => item.toLowerCase() !== term.toLowerCase())].slice(
    0,
    MAX_RECENT
  )

  try {
    localStorage.setItem(`recentSearches:${userId}`, JSON.stringify(next))
  } catch {
    // Storage can be blocked. The list still works for this visit.
  }

  return next
}

function clearRecent(userId) {
  try {
    localStorage.removeItem(`recentSearches:${userId}`)
  } catch {
    // ignored on purpose
  }

  return []
}

function EventsPage({ user, onBack, onLogout, initialEventId = null, initialSearch = '' }) {
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState(initialEventId)
  const [message, setMessage] = useState({ text: '', type: '' })
  const [submitting, setSubmitting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [searchText, setSearchText] = useState(initialSearch)
  const [activeSearch, setActiveSearch] = useState(initialSearch.trim())
  const [searching, setSearching] = useState(false)
  const [eventNameInput, setEventNameInput] = useState('') // F7: what is typed in the filter boxes, and the filters applied to the list right now
  const [clubNameInput, setClubNameInput] = useState('')
  const [filters, setFilters] = useState({ eventName: '', clubName: '' })
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, totalEvents: 0 }) // F8: which page is showing
  const latestRequest = useRef(0)
  const [recentSearches, setRecentSearches] = useState(() => loadRecent(user.id))
  const authHeaders = { Authorization: `Bearer ${user.sessionToken}` }

  useEffect(() => {
    //Loads all events
    const loadEvents = async () => {
      try {

        // The list loads one page at a time. When an event is opened directly (from the dashboard,
        // wish list...) every event is loaded, so that event is found whatever page it is on.
        const params = new URLSearchParams()
        if (initialSearch.trim()) params.set('search', initialSearch.trim())
        if (initialEventId === null) params.set('page', '1')
        const query = params.toString() ? `?${params}` : ''
        const response = await fetch(`${API}/events${query}`, { headers: authHeaders })
        const data = await response.json()

        if (response.status === 401) {
          onLogout()
          return
        }

        if (!response.ok) {
          throw new Error(data.message || 'Failed to load events.')
        }

        setEvents(data.events)
        setPagination(data.pagination || singlePage(data.events))
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }

    loadEvents()
  }, [user.id])

  //Replaces one event in the list with the fresh copy from the server
  const updateEvent = (updated) => {
    setEvents((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
  }

  //Sends POST (register) or DELETE (cancel)
  const changeRegistration = async (eventId, method) => {
    if (submitting) return

    setSubmitting(true)
    setMessage({ text: '', type: '' })

    try {
      const response = await fetch(`${API}/events/${eventId}/register`, { method, headers: authHeaders })
      const data = await response.json()

      if (response.status === 401) {
        onLogout()
        return
      }

      // The server sends the latest event data even on errors, so counts stay correct.
      if (data.event) {
        updateEvent(data.event)
      }

      if (!response.ok) {
        throw new Error(data.message || 'Something went wrong. Please try again.')
      }

      setMessage({ text: data.message, type: 'success' })
    } catch (err) {
      setMessage({ text: err.message, type: 'error' })
    } finally {
      setSubmitting(false)
    }
  }


    //Sends POST (save) or DELETE (remove) for the wish list - F5.4
  const changeSaved = async (eventId, method) => {
    if (saving) return

    setSaving(true)
    setMessage({ text: '', type: '' })

    try {
      const response = await fetch(`${API}/events/${eventId}/save`, { method, headers: authHeaders })
      const data = await response.json()

      if (response.status === 401) {
        onLogout()
        return
      }

      if (data.event) {
        updateEvent(data.event)
      }

      if (!response.ok) {
        throw new Error(data.message || 'Something went wrong. Please try again.')
      }

      setMessage({ text: data.message, type: 'success' })
    } catch (err) {
      setMessage({ text: err.message, type: 'error' })
    } finally {
      setSaving(false)
    }
  }

  // F5.5: share an event
  const shareText = (item) => `${item.title} - ${item.date} at ${item.location} (${item.clubName}) #CampusConnect`
  const shareLink = () => window.location.origin + window.location.pathname

  const shareOnX = (item) => {
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText(item))}&url=${encodeURIComponent(shareLink())}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  // Instagram has no web share link, so the text is copied to paste into a post or story.
  const copyForInstagram = async (item) => {
    try {
      await navigator.clipboard.writeText(`${shareText(item)} ${shareLink()}`)
      setMessage({ text: 'Event details copied. Paste them into your Instagram post or story.', type: 'success' })
    } catch {
      setMessage({ text: 'Could not copy automatically. Please copy the event details by hand.', type: 'error' })
    }
  }

  const selectEvent = (id) => {
    setSelectedId(id)
    setMessage({ text: '', type: '' })
  }

  // Loads one page of events for a search, filters and page number (F6.1, F7.1, F8.1).
  // Every change of search, filter or page goes through here, so they always work together (F8.1.5).
  const fetchEvents = async ({ search, eventName, clubName, page }) => {
    const requestId = ++latestRequest.current

    setSearching(true)
    setMessage({ text: '', type: '' })

    try {
      const params = new URLSearchParams({ page: String(page) })
      if (search) params.set('search', search)
      if (eventName) params.set('eventName', eventName)
      if (clubName) params.set('clubName', clubName)

      const response = await fetch(`${API}/events?${params}`, { headers: authHeaders })
      const data = await response.json()

      // A newer request was started while this one was running, so this answer is out of date.
      if (requestId !== latestRequest.current) return

      if (response.status === 401) {
        onLogout()
        return
      }

      if (!response.ok) {
        throw new Error(data.message || 'Could not load events. Please try again.')
      }

      setEvents(data.events)
      setPagination(data.pagination || singlePage(data.events))
      setActiveSearch(search)
      setFilters({ eventName, clubName })
    } catch (err) {
      if (requestId === latestRequest.current) {
        setMessage({ text: err.message, type: 'error' })
      }
    } finally {
      if (requestId === latestRequest.current) {
        setSearching(false)
      }
    }
  }

  // F6.1: a new search keeps the filters and starts at page 1. An empty search shows the full list.
  const runSearch = (text) => {
  const term = text.trim()

  if (term) setRecentSearches(saveRecent(user.id, term))
    return fetchEvents({ search: term, ...filters, page: 1 })
  }

  // F6.1.7: click a recent search to run it again.
  const repeatSearch = (term) => {
    setSearchText(term)
    runSearch(term)
  }

  const forgetSearches = () => setRecentSearches(clearRecent(user.id))

  // F8.1.3: go to another page. The search and filters stay.
  const goToPage = (page) => fetchEvents({ search: activeSearch, ...filters, page })

  // F7.1.4: remove one filter. The other filter and the search stay.
  const removeFilter = (name) => {
    const next = { ...filters, [name]: '' }
    setEventNameInput(next.eventName)
    setClubNameInput(next.clubName)
    fetchEvents({ search: activeSearch, ...next, page: 1 })
  }

  // F7.1.5: reset the search and all filters, and return to the full list.
  const resetAll = () => {
    setSearchText('')
    setEventNameInput('')
    setClubNameInput('')
    fetchEvents({ search: '', eventName: '', clubName: '', page: 1 })
  }

  // F7.1.6: the list updates by itself a moment after the user stops typing in a filter.
  useEffect(() => {
    const timer = setTimeout(() => {
    const next = { eventName: eventNameInput.trim(), clubName: clubNameInput.trim() }

      if (next.eventName !== filters.eventName || next.clubName !== filters.clubName) {
        fetchEvents({ search: activeSearch, ...next, page: 1 })
      }
    }, 400)

    return () => clearTimeout(timer)
  }, [eventNameInput, clubNameInput])

  const handleSearchSubmit = (e) => {
    e.preventDefault()
    runSearch(searchText)
  }

  // F6.1.6: clear the search and show the full list again.
  const clearSearch = () => {
    setSearchText('')
    runSearch('')
  }

  const selected = events.find((item) => item.id === selectedId)
  const feedback = message.text && <p className={`form-message ${message.type}`} role={message.type === 'error' ? 'alert' : 'status'}>{message.text}</p>
  const hasCriteria = Boolean(activeSearch || filters.eventName || filters.clubName)
  const canReset = hasCriteria || Boolean(searchText || eventNameInput || clubNameInput)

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

  if (loading) {
    return null
  }

  if (selected) {
    const isFull = selected.currentCount >= selected.maxCapacity
    const spotsLeft = Math.max(selected.maxCapacity - selected.currentCount, 0)

    return (
      <main id="main" tabIndex={-1} className="profile-shell">
        <header className="profile-banner">
          <button
            type="button"
            className="profile-back-btn"
            onClick={() => (initialEventId === null ? selectEvent(null) : onBack())}
            aria-label={initialEventId === null ? 'Back to events' : 'Back to previous page'}
          >
            ←
          </button>
          <h1>{selected.title}</h1>
          <p className="profile-student-id">🏛️ {selected.clubName}</p>
        </header>

        <div className="profile-body">
          <section className="profile-card">
            <h2>📋 Event Details</h2>
            <div className="profile-info-row">
              <div>
                <p className="profile-info-label">Description</p>
                <p className="profile-info-value">{selected.description || 'No description provided.'}</p>
              </div>
            </div>
            <div className="profile-info-row">
              <div>
                <p className="profile-info-label">Date</p>
                <p className="profile-info-value">📅 {selected.date}</p>
              </div>
            </div>
            <div className="profile-info-row">
              <div>
                <p className="profile-info-label">Location</p>
                <p className="profile-info-value">📍 {selected.location}</p>
              </div>
            </div>
            <div className="profile-info-row">
              <div>
                <p className="profile-info-label">Spots</p>
                <p className="profile-info-value">
                  {selected.currentCount} / {selected.maxCapacity} registered ({spotsLeft} left)
                  {selected.isWaitlisted ? ' · ⏳ You are on the waitlist' : isFull && selected.waitlistEnabled ? ' · Waitlist open' : ''}
                </p>
              </div>
            </div>
          </section>

          {feedback}

          {selected.isRegistered ? (
            <button
              type="button"
              className="secondary-btn"
              disabled={submitting}
              onClick={() => changeRegistration(selected.id, 'DELETE')}
            >
              {submitting ? 'Cancelling...' : 'Cancel Registration'}
            </button>
          ) : selected.isWaitlisted ? (
            <button
              type="button"
              className="secondary-btn"
              disabled={submitting}
              onClick={() => changeRegistration(selected.id, 'DELETE')}
            >
              {submitting ? 'Leaving...' : 'Leave Waitlist'}
            </button>
          ) : (
            <button
              type="button"
              className="primary-btn"
              disabled={submitting || (isFull && !selected.waitlistEnabled)}
              onClick={() => changeRegistration(selected.id, 'POST')}
            >
              {isFull
                ? selected.waitlistEnabled
                  ? submitting ? 'Joining...' : 'Join Waitlist'
                  : 'Event Full'
                : submitting ? 'Registering...' : 'Register'}
            </button>
          )}
          
          <button
            type="button"
            className="secondary-btn"
            disabled={saving}
            onClick={() => changeSaved(selected.id, selected.isSaved ? 'DELETE' : 'POST')}
          >
            {selected.isSaved ? '★ Saved (click to remove)' : '☆ Save Event'}
          </button>
          <button type="button" className="secondary-btn" onClick={() => shareOnX(selected)}>
            🐦 Share on X
          </button>
          <button type="button" className="secondary-btn" onClick={() => copyForInstagram(selected)}>
            📸 Copy for Instagram
          </button>
        </div>
      </main>
    )
  }

  return (
    <main id="main" tabIndex={-1} className="profile-shell">
      <header className="profile-banner">
        <button type="button" className="profile-back-btn" onClick={onBack} aria-label="Back to dashboard">
          ←
        </button>
        <h1>Campus Events</h1>
      </header>

      <div className="profile-body">
        <section className="profile-card">
          <h2>🔍 Search Events</h2>
          <form className="search-form" onSubmit={handleSearchSubmit} role="search">
            <input
              type="search"
              className="search-input"
              aria-label="Search events"
              placeholder="Search by event name or club name..."
              maxLength={100}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
            <button type="submit" className="primary-btn search-btn" disabled={searching}>
              {searching ? 'Searching...' : 'Search'}
            </button>
            {(activeSearch || searchText) && (
              <button type="button" className="secondary-btn search-btn" disabled={searching} onClick={clearSearch}>
                Clear
              </button>
            )}
          </form>
          {recentSearches.length > 0 && (
            <div className="recent-searches" role="group" aria-label="Recent searches">
              <span className="profile-info-label">Recent:</span>
              {recentSearches.map((term) => (
                <button
                  type="button"
                  key={term}
                  className="filter-chip"
                  disabled={searching}
                  onClick={() => repeatSearch(term)}
                >
                  🕘 {term}
                </button>
              ))}
              <button type="button" className="recent-clear" onClick={forgetSearches}>
                Clear history
              </button>
            </div>
          )}
          {feedback}
        </section>

        <section className="profile-card">
          <h2>🎛️ Filter Events</h2>
          <div className="filter-fields">
            <input
              type="text"
              className="search-input"
              aria-label="Filter by event name"
              placeholder="Event name..."
              maxLength={100}
              value={eventNameInput}
              onChange={(e) => setEventNameInput(e.target.value)}
            />
            <input
              type="text"
              className="search-input"
              aria-label="Filter by club name"
              placeholder="Club name..."
              maxLength={100}
              value={clubNameInput}
              onChange={(e) => setClubNameInput(e.target.value)}
            />
          </div>

          {canReset && (
            <div className="filter-chips">
              {filters.eventName && (
                <button
                  type="button"
                  className="filter-chip"
                  aria-label={`Remove event name filter ${filters.eventName}`}
                  onClick={() => removeFilter('eventName')}
                >
                  Event: {filters.eventName} ✕
                </button>
              )}
              {filters.clubName && (
                <button
                  type="button"
                  className="filter-chip"
                  aria-label={`Remove club name filter ${filters.clubName}`}
                  onClick={() => removeFilter('clubName')}
                >
                  Club: {filters.clubName} ✕
                </button>
              )}
              <button type="button" className="filter-chip filter-chip-reset" onClick={resetAll}>
                Reset all
              </button>
            </div>
          )}
        </section>

        <section className="profile-card">
          <h2>{activeSearch ? `🔍 Results for "${activeSearch}"` : hasCriteria ? '🔍 Filtered Events' : '🎪 All Events'}</h2>
          {hasCriteria && (
            <p className="profile-info-label search-count">
              {pagination.totalEvents} {pagination.totalEvents === 1 ? 'event' : 'events'} found
            </p>
          )}
          {events.length === 0 ? (
            <div className="profile-empty-state">
              <span aria-hidden="true">{hasCriteria ? '🔍' : '🎪'}</span>
              <p>
                {activeSearch
                  ? `No matching events were found for "${activeSearch}".`
                  : hasCriteria
                    ? 'No matching events were found for these filters.'
                    : 'No events available yet'}
              </p>
            </div>
          ) : (
            events.map((item) => (
              <div className="profile-info-row" key={item.id}>
                <span className="profile-info-icon">🎉</span>
                <div>
                  <p className="profile-info-value">{item.title}</p>
                  <p className="profile-info-label">
                    📅 {item.date} · 🏛️ {item.clubName}
                    {item.isRegistered ? ' · ✅ Registered' : ''}
                    {item.isWaitlisted ? ' · ⏳ Waitlisted' : ''}
                    {item.isSaved ? ' · ⭐ Saved' : ''}
                  </p>
                  <button type="button" className="secondary-btn" onClick={() => selectEvent(item.id)}>
                    View Details
                  </button>
                </div>
              </div>
            ))
          )}

          {pagination.totalEvents > 0 && (
            <nav className="pagination" aria-label="Event pages">
              <button
                type="button"
                className="secondary-btn page-btn"
                disabled={searching || pagination.page <= 1}
                onClick={() => goToPage(pagination.page - 1)}
              >
                ← Previous
              </button>
              <span className="page-info">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                className="secondary-btn page-btn"
                disabled={searching || pagination.page >= pagination.totalPages}
                onClick={() => goToPage(pagination.page + 1)}
              >
                Next →
              </button>
            </nav>
          )}
        </section>
      </div>
    </main>
  )
}

export default EventsPage