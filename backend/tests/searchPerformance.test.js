process.env.DB_PATH = ':memory:'
process.env.JWT_SECRET = 'jest-session-secret-with-at-least-32-characters'

const request = require('supertest')
const app = require('./testApp')
const db = require('../db/connection')
const users = require('../data/users')
const { hashPassword } = require('../utils/password')
const { createSessionToken } = require('../utils/sessionToken')

// NF4.2: search results must come back within 2 seconds. A17 uses a large dataset.
const LIMIT_MS = 2000
const CLUBS = 50
const EVENTS_PER_CLUB = 200 // 50 clubs x 200 events = 10,000 events

const TOPICS = ['Chess', 'Painting', 'Robotics', 'Hiking', 'Coding', 'Music', 'Debate', 'Film', 'Cooking', 'Yoga']

let auth

beforeAll(() => {
  const owner = users.insertUser({
    fullName: 'Owner',
    email: 'owner@test.com',
    studentId: '00000001',
    passwordHash: hashPassword('Password1'),
  })
  const student = users.insertUser({
    fullName: 'Student',
    email: 'student@test.com',
    studentId: '00000002',
    passwordHash: hashPassword('Password1'),
  })
  auth = { Authorization: `Bearer ${createSessionToken(student)}` }

  const insertClub = db.prepare('INSERT INTO clubs (admin_user_id, club_name, description) VALUES (?, ?, ?)')
  const insertEvent = db.prepare(
    'INSERT INTO events (club_id, title, description, event_date, location, max_capacity) VALUES (?, ?, ?, ?, ?, ?)'
  )

  // One transaction makes inserting 10,000 rows take well under a second.
  db.transaction(() => {
    for (let c = 0; c < CLUBS; c += 1) {
      const clubName = `${TOPICS[c % TOPICS.length]} Club ${c}`
      const clubId = Number(insertClub.run(owner.id, clubName, 'A club').lastInsertRowid)

      for (let e = 0; e < EVENTS_PER_CLUB; e += 1) {
        const day = String((e % 28) + 1).padStart(2, '0')
        insertEvent.run(clubId, `${TOPICS[e % TOPICS.length]} Meetup ${c}-${e}`, 'Weekly meetup', `2030-06-${day} 18:00:00`, 'Main Hall', 50)
      }
    }
  })()
}, 60000)

afterAll(() => {
  db.close()
})

// Runs one request and returns how long it took in milliseconds.
async function timed(query) {
  const start = performance.now()
  const response = await request(app).get('/events').query(query).set(auth)
  const ms = performance.now() - start

  return { response, ms }
}

describe('search response time (A17, NF4.2)', () => {
  test('the test data really is large', () => {
    expect(db.prepare('SELECT COUNT(*) AS total FROM events').get().total).toBe(CLUBS * EVENTS_PER_CLUB)
  })

  test.each([
    ['event name keyword', { search: 'chess', page: '1' }],
    ['partial keyword', { search: 'pain', page: '1' }],
    ['club name keyword', { search: 'robotics club', page: '1' }],
    ['two keywords', { search: 'yoga meetup', page: '1' }],
    ['keyword with no match', { search: 'zzzzzz', page: '1' }],
    ['keyword on the last page', { search: 'meetup', page: '2500' }],
  ])('%s answers in under 2 seconds', async (_name, query) => {
    await timed(query) // first call warms up the database cache

    const { response, ms } = await timed(query)

    expect(response.status).toBe(200)
    expect(ms).toBeLessThan(LIMIT_MS)
  })

  test('a search without a page number (every match at once) also answers in under 2 seconds', async () => {
    const { response, ms } = await timed({ search: 'chess' })

    expect(response.status).toBe(200)
    expect(response.body.events.length).toBeGreaterThan(1000)
    expect(ms).toBeLessThan(LIMIT_MS)
  })

  test('20 searches in a row stay under 2 seconds each', async () => {
    const words = ['chess', 'paint', 'robot', 'hike', 'code']
    const slowest = { ms: 0 }

    for (let i = 0; i < 20; i += 1) {
      const { response, ms } = await timed({ search: words[i % words.length], page: '1' })

      expect(response.status).toBe(200)
      slowest.ms = Math.max(slowest.ms, ms)
    }

    expect(slowest.ms).toBeLessThan(LIMIT_MS)
  })
})