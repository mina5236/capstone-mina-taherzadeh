process.env.DB_PATH = ':memory:'
process.env.JWT_SECRET = 'jest-session-secret-with-at-least-32-characters'

const request = require('supertest')
const app = require('./testApp')
const db = require('../db/connection')
const users = require('../data/users')
const registrations = require('../data/registrations')
const { hashPassword } = require('../utils/password')
const { createSessionToken } = require('../utils/sessionToken')

let counter = 0

function makePerson() {
  counter += 1
  const user = users.insertUser({
    fullName: `Student ${counter}`,
    email: `s${counter}@test.com`,
    studentId: String(counter).padStart(8, '0'),
    passwordHash: hashPassword('Password1'),
  })
  return { id: user.id, auth: { Authorization: `Bearer ${createSessionToken(user)}` } }
}

function makeClub(ownerId, name, status = 'approved') {
  return Number(
    db
      .prepare('INSERT INTO clubs (admin_user_id, club_name, description, status) VALUES (?, ?, ?, ?)')
      .run(ownerId, name, 'A club', status).lastInsertRowid
  )
}

function makeEvent(clubId, title, date) {
  return Number(
    db
      .prepare('INSERT INTO events (club_id, title, description, event_date, location, max_capacity) VALUES (?, ?, ?, ?, ?, ?)')
      .run(clubId, title, `${title} description text`, date, 'Main Hall', 50).lastInsertRowid
  )
}

const search = (student, text) => request(app).get('/events').query({ search: text }).set(student.auth)
const titles = (response) => response.body.events.map((item) => item.title)

let student

beforeEach(() => {
  db.exec(`
    DELETE FROM event_registrations;
    DELETE FROM saved_events;
    DELETE FROM events;
    DELETE FROM club_requests;
    DELETE FROM clubs;
    DELETE FROM users;
  `)

  const owner = makePerson()
  student = makePerson()

  const chess = makeClub(owner.id, 'Chess Club')
  const art = makeClub(owner.id, 'Art Club')
  const robotics = makeClub(owner.id, 'Robotics Society')
  const hidden = makeClub(owner.id, 'Secret Chess Club', 'inactive')

  makeEvent(chess, 'Chess Tournament', '2030-01-01 10:00:00')
  makeEvent(chess, 'Beginner Lessons', '2030-01-02 10:00:00')
  makeEvent(art, 'Painting Night', '2030-01-03 10:00:00')
  makeEvent(robotics, 'Robot Build Day', '2030-01-04 10:00:00')
  makeEvent(art, 'Chess and Art Mix', '2030-01-05 10:00:00')
  makeEvent(hidden, 'Secret Chess Night', '2030-01-06 10:00:00')
})

afterAll(() => {
  db.close()
})

describe('search endpoint GET /events?search= (A13, F6.1)', () => {
  test('needs a login', async () => {
    const response = await request(app).get('/events').query({ search: 'chess' })

    expect(response.status).toBe(401)
  })

  test('returns the events whose name matches the keyword (F6.1.1, F6.1.3)', async () => {
    const response = await search(student, 'painting')

    expect(response.status).toBe(200)
    expect(titles(response)).toEqual(['Painting Night'])
    expect(response.body.events[0]).toEqual(
      expect.objectContaining({ clubName: 'Art Club', location: 'Main Hall', maxCapacity: 50, isRegistered: false })
    )
  })

  test('returns the events whose club name matches the keyword (F6.1.1)', async () => {
    const response = await search(student, 'robotics')

    expect(response.status).toBe(200)
    expect(titles(response)).toEqual(['Robot Build Day'])
  })

  test('accepts partial keywords and ignores case (F6.1.2)', async () => {
    const response = await search(student, 'CHES')

    expect(response.status).toBe(200)
    expect(titles(response)).toEqual(['Chess Tournament', 'Beginner Lessons', 'Chess and Art Mix'])
  })

  test('answers 200 with an empty list when nothing matches (F6.1.4)', async () => {
    const response = await search(student, 'zzzz')

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ events: [] })
  })

  test('a new search replaces the results of the old one (F6.1.5)', async () => {
    const first = await search(student, 'painting')
    const second = await search(student, 'robot')

    expect(titles(first)).toEqual(['Painting Night'])
    expect(titles(second)).toEqual(['Robot Build Day'])
  })

  test('no keyword, an empty keyword or a blank keyword returns the full list (F6.1.6)', async () => {
    const none = await request(app).get('/events').set(student.auth)
    const empty = await search(student, '')
    const blank = await search(student, '   ')

    expect(none.body.events).toHaveLength(5)
    expect(titles(empty)).toEqual(titles(none))
    expect(titles(blank)).toEqual(titles(none))
  })

  test('hidden control characters in the keyword are removed', async () => {
    const response = await search(student, '\u0001painting\u0007')

    expect(response.status).toBe(200)
    expect(titles(response)).toEqual(['Painting Night'])
  })

  test('never returns events of a deactivated club', async () => {
    const response = await search(student, 'secret')

    expect(response.status).toBe(200)
    expect(response.body.events).toEqual([])
  })

  test('shows whether the student who searched is registered', async () => {
    const tournament = db.prepare("SELECT event_id FROM events WHERE title = 'Chess Tournament'").get().event_id
    registrations.registerUser(student.id, tournament)

    const response = await search(student, 'chess')

    expect(response.body.events.find((item) => item.title === 'Chess Tournament').isRegistered).toBe(true)
    expect(response.body.events.find((item) => item.title === 'Beginner Lessons').isRegistered).toBe(false)
  })

  test('search works together with a page number (F8.1.5)', async () => {
    const response = await request(app).get('/events').query({ search: 'chess', page: '1' }).set(student.auth)

    expect(response.status).toBe(200)
    expect(response.body.events).toHaveLength(3)
    expect(response.body.pagination).toEqual({ page: 1, pageSize: 6, totalEvents: 3, totalPages: 1 })
  })

  test('% and _ are normal characters, not wildcards', async () => {
    expect((await search(student, '%')).body.events).toEqual([])
    expect((await search(student, '_')).body.events).toEqual([])
  })

  test('SQL in the keyword is harmless', async () => {
    const response = await search(student, "'; DROP TABLE events; --")

    expect(response.status).toBe(200)
    expect(response.body.events).toEqual([])
    expect(db.prepare('SELECT COUNT(*) AS total FROM events').get().total).toBe(6)
  })

  test('accepts a keyword of exactly 100 characters', async () => {
    const response = await search(student, 'a'.repeat(100))

    expect(response.status).toBe(200)
  })

  test('rejects a keyword longer than 100 characters', async () => {
    const response = await search(student, 'a'.repeat(101))

    expect(response.status).toBe(400)
    expect(response.body.message).toBe('Search text must be 100 characters or fewer.')
  })

  test('rejects a keyword sent twice (not a single text)', async () => {
    const response = await request(app).get('/events?search=chess&search=art').set(student.auth)

    expect(response.status).toBe(400)
    expect(response.body.message).toBe('Search text is not valid.')
  })
})