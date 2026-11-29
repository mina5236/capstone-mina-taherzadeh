const db = require('../db/connection')

//registration event for user
//A transaction with these steps: 1) the event must exist and its club must be approved. 2) You must not already be registered (ALREADY_REGISTERED). 3) current_count >= max_capacity means FULL. 4) Insert the registration and add 1 to current_count
function findEventsByUser(userId) {
  const rows = db
    .prepare(
      `SELECT e.event_id, e.title, e.event_date, e.location, c.club_name
       FROM event_registrations r
       JOIN events e ON e.event_id = r.event_id
       JOIN clubs c ON c.club_id = e.club_id
       WHERE r.user_id = ? AND r.status = 'registered'
       ORDER BY e.event_date`
    )
    .all(userId)

  return rows.map((row) => ({
    id: row.event_id,
    title: row.title,
    date: row.event_date,
    location: row.location,
    clubName: row.club_name
  }))
}

// Moves students from the waitlist into free seats, oldest first (F4.6).
// Call it inside a transaction, right after a seat is freed or the capacity goes up.
function fillFreeSeats(eventId) {
  const event = db.prepare('SELECT max_capacity, current_count FROM events WHERE event_id = ?').get(eventId)

  if (!event) return 0

  const freeSeats = event.max_capacity - event.current_count

  if (freeSeats <= 0) return 0

  const waiting = db
    .prepare(
      `SELECT registration_id FROM event_registrations
       WHERE event_id = ? AND status = 'waitlisted'
       ORDER BY registered_at, registration_id
       LIMIT ?`
    )
    .all(eventId, freeSeats)

  const promote = db.prepare(
    "UPDATE event_registrations SET status = 'registered', registered_at = datetime('now') WHERE registration_id = ?"
  )
  waiting.forEach((row) => promote.run(row.registration_id))

  db.prepare('UPDATE events SET current_count = current_count + ? WHERE event_id = ?').run(waiting.length, eventId)

  return waiting.length
}

// A transaction keeps the registration row and current_count in sync,
// and stops two requests from filling the last seat at the same time.
// When the event is full and its waitlist is on, the student joins the waitlist instead.
const registerUser = db.transaction((userId, eventId) => {
  const event = db
    .prepare(
      `SELECT e.max_capacity, e.current_count, e.waitlist_enabled
       FROM events e
       JOIN clubs c ON c.club_id = e.club_id
       WHERE e.event_id = ? AND c.status = 'approved'`
    )
    .get(eventId)

  if (!event) return { error: 'NOT_FOUND' }

  const existing = db
    .prepare('SELECT status FROM event_registrations WHERE user_id = ? AND event_id = ?')
    .get(userId, eventId)

  if (existing) {
    return { error: existing.status === 'waitlisted' ? 'ALREADY_WAITLISTED' : 'ALREADY_REGISTERED' }
  }

  if (event.current_count >= event.max_capacity) {
    if (!event.waitlist_enabled) return { error: 'FULL' }

    db.prepare("INSERT INTO event_registrations (user_id, event_id, status) VALUES (?, ?, 'waitlisted')").run(
      userId,
      eventId
    )

    return { ok: true, waitlisted: true }
  }

  db.prepare('INSERT INTO event_registrations (user_id, event_id) VALUES (?, ?)').run(userId, eventId)
  db.prepare('UPDATE events SET current_count = current_count + 1 WHERE event_id = ?').run(eventId)

  return { ok: true }
})

// Cancels a registration or leaves the waitlist. A freed seat goes to the first student waiting.
const cancelRegistration = db.transaction((userId, eventId) => {
  const existing = db
    .prepare('SELECT status FROM event_registrations WHERE user_id = ? AND event_id = ?')
    .get(userId, eventId)

  if (!existing) return { error: 'NOT_REGISTERED' }

  db.prepare('DELETE FROM event_registrations WHERE user_id = ? AND event_id = ?').run(userId, eventId)

  if (existing.status === 'waitlisted') return { ok: true, wasWaitlisted: true }

  db.prepare('UPDATE events SET current_count = MAX(current_count - 1, 0) WHERE event_id = ?').run(eventId)
  fillFreeSeats(eventId)

  return { ok: true }
})

module.exports = { findEventsByUser, registerUser, cancelRegistration, fillFreeSeats }