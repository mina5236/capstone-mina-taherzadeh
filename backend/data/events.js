const db = require('../db/connection')

// Selects event fields, the club name, whether this user is registered and whether they saved it.
// Only events of approved clubs appear
const SELECT_EVENT = `
  SELECT e.event_id, e.title, e.description, e.event_date, e.location,
         e.max_capacity, e.current_count, e.waitlist_enabled, c.club_name,
         (
           SELECT r.status FROM event_registrations r
           WHERE r.event_id = e.event_id AND r.user_id = ?
          ) AS my_status,
         EXISTS (
           SELECT 1 FROM saved_events s
           WHERE s.event_id = e.event_id AND s.user_id = ?
         ) AS is_saved
  FROM events e
  JOIN clubs c ON c.club_id = e.club_id
  WHERE c.status = 'approved'
`

//Renames database columns to what the page uses (maxCapacity, currentCount, isRegistered, isSaved)
function toEvent(row) {
  if (!row) return null

  return {
    id: row.event_id,
    title: row.title,
    description: row.description,
    date: row.event_date,
    location: row.location,
    clubName: row.club_name,
    maxCapacity: row.max_capacity,
    currentCount: row.current_count,
    waitlistEnabled: !!row.waitlist_enabled,
    isRegistered: row.my_status === 'registered',
    isWaitlisted: row.my_status === 'waitlisted',
    isSaved: !!row.is_saved
  }
}

// Makes "%" and "_" in the search text count as normal characters in LIKE.
function escapeLike(value) {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`)
}

// How many events one page shows (F8.1.1). The server decides this, not the browser.
const PAGE_SIZE = 6

// Builds the "AND (...)" part of a query: every word of the text must match one of the given columns.
// Upper and lower case do not matter, and partial words work ("ches" finds "Chess").
// The column names come from this file only, and the text only ever goes in as ? values.
function wordConditions(text, columns) {
  const words = String(text).trim().split(/\s+/).filter(Boolean).slice(0, 5)

  const sql = words
    .map(() => `AND (${columns.map((column) => `${column} LIKE ? ESCAPE '\\'`).join(' OR ')})`)
    .join(' ')

  const params = words.flatMap((word) => columns.map(() => `%${escapeLike(word)}%`))

  return { sql, params }
}

// F6.1 search, F7.1 filters and F8.1 pagination in one function.
// - search:    matches the event name OR the club name
// - eventName: filter on the event name only
// - clubName:  filter on the club name only
// All of them can be used together (every one must match).
// - page:      when given, only that page is returned (with page information). When null, every match is returned.
function listEvents(userId, { search = '', eventName = '', clubName = '', page = null } = {}) {
  const parts = [
    wordConditions(search, ['e.title', 'c.club_name']),
    wordConditions(eventName, ['e.title']),
    wordConditions(clubName, ['c.club_name'])
  ]

  const query = `${SELECT_EVENT} ${parts.map((part) => part.sql).join(' ')}`
  const params = [userId, userId, ...parts.flatMap((part) => part.params)]

  if (page === null) {
    return { events: db.prepare(`${query} ORDER BY e.event_date`).all(...params).map(toEvent) }
  }

  const { total } = db.prepare(`SELECT COUNT(*) AS total FROM (${query})`).get(...params)
  const totalPages = Math.max(Math.ceil(total / PAGE_SIZE), 1)
  const currentPage = Math.min(Math.max(page, 1), totalPages)

  const rows = db
    .prepare(`${query} ORDER BY e.event_date, e.event_id LIMIT ? OFFSET ?`)
    .all(...params, PAGE_SIZE, (currentPage - 1) * PAGE_SIZE)

  return {
    events: rows.map(toEvent),
    pagination: { page: currentPage, pageSize: PAGE_SIZE, totalEvents: total, totalPages }
  }
}

function findEventById(eventId, userId) {
  return toEvent(db.prepare(`${SELECT_EVENT} AND e.event_id = ?`).get(userId, userId, eventId))
}

module.exports = { listEvents, findEventById }