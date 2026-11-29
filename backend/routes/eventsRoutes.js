const express = require('express')
const events = require('../data/events')
const registrations = require('../data/registrations')
const { requireAuth } = require('../utils/requireAuth')
const { cleanText } = require('../utils/sanitize')

const router = express.Router()

function parseEventId(req) {
  const id = Number(req.params.eventId)
  return Number.isInteger(id) && id > 0 ? id : null
}

// Reads one optional text value from the query string. Returns { text } or { error }.
function readText(value, label) {
  if (value === undefined) {
    return { text: '' }
  }

  if (typeof value !== 'string') {
    return { error: `${label} text is not valid.` }
  }

  const text = cleanText(value)

  if (text.length > 100) {
    return { error: `${label} text must be 100 characters or fewer.` }
  }

  return { text }
}

// Returns the events. Optional query values:
//   ?search=     keyword in the event name or club name (F6.1)
//   ?eventName=  filter by event name (F7.1.1)
//   ?clubName=   filter by club name (F7.1.1)
//   ?page=       only that page of results (F8.1). Without it, every matching event is returned.
// Search, filters and page can be combined (F7.1.2, F8.1.5).
router.get('/events', requireAuth, (req, res) => {
  const search = readText(req.query.search, 'Search')
  const eventName = readText(req.query.eventName, 'Event name filter')
  const clubName = readText(req.query.clubName, 'Club name filter')
  const failed = [search, eventName, clubName].find((item) => item.error)

  if (failed) {
    return res.status(400).json({ message: failed.error })
  }

  let page = null

  if (req.query.page !== undefined) {
    if (typeof req.query.page !== 'string' || !/^[1-9]\d{0,5}$/.test(req.query.page)) {
      return res.status(400).json({ message: 'Page number is not valid.' })
    }

    page = Number(req.query.page)
  }

  return res.status(200).json(
    events.listEvents(req.userId, {
      search: search.text,
      eventName: eventName.text,
      clubName: clubName.text,
      page
    })
  )
})

//Returns one event, or 404 - events list
router.get('/events/:eventId', requireAuth, (req, res) => {
  const eventId = parseEventId(req)
  const event = eventId ? events.findEventById(eventId, req.userId) : null

  if (!event) {
    return res.status(404).json({ message: 'Event not found.' })
  }

  return res.status(200).json({ event })
})

//Calls registerUser. The answer is 404, 409 already registered, 409 full, or 201 with “You are registered for this event.” The latest event data always comes back
router.post('/events/:eventId/register', requireAuth, (req, res) => {
  const eventId = parseEventId(req)

  if (!eventId) {
    return res.status(404).json({ message: 'Event not found.' })
  }

  const result = registrations.registerUser(req.userId, eventId)

  if (result.error === 'NOT_FOUND') {
    return res.status(404).json({ message: 'Event not found.' })
  }

  const event = events.findEventById(eventId, req.userId)

  if (result.error === 'ALREADY_REGISTERED') {
    return res.status(409).json({ message: 'You are already registered for this event.', event })
  }

  if (result.error === 'ALREADY_WAITLISTED') {
    return res.status(409).json({ message: 'You are already on the waitlist for this event.', event })
  }

  if (result.error === 'FULL') {
    return res.status(409).json({ message: 'This event is full.', event })
  }

  if (result.waitlisted) {
    return res.status(201).json({
      message: 'This event is full, so you were added to the waitlist. We will register you if a spot opens.',
      event
    })
  }

  return res.status(201).json({ message: 'You are registered for this event.', event })
})

//Calls cancelRegistration. The answer is 404 if you weren’t registered, or 200 “Your registration has been cancelled.”
router.delete('/events/:eventId/register', requireAuth, (req, res) => {
  const eventId = parseEventId(req)

  if (!eventId) {
    return res.status(404).json({ message: 'Event not found.' })
  }

  const result = registrations.cancelRegistration(req.userId, eventId)
  const event = events.findEventById(eventId, req.userId)

  if (result.error === 'NOT_REGISTERED') {
    return res.status(404).json({ message: 'You are not registered for this event.', event })
  }

  return res.status(200).json({
    message: result.wasWaitlisted ? 'You have left the waitlist.' : 'Your registration has been cancelled.',
    event
  })
})

module.exports = router