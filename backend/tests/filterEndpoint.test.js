process.env.DB_PATH = ':memory:'
process.env.JWT_SECRET = 'jest-session-secret-with-at-least-32-characters'

const request = require('supertest')
const app = require('./testApp')
const db = require('../db/connection')
const users = require('../data/users')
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

let day = 0

function makeEvent(clubId, title) {
  day += 1
  const date = `2030-01-${String(day).padStart(2, '0')} 10:00:00`

  return Number(
    db
      .prepare('INSERT INTO events (club_id, title, description, event_date, location, max_capacity) VALUES (?, ?, ?, ?, ?, ?)')
      .run(clubId, title, `${title} description text`, date, 'Main Hall', 50).lastInsertRowid
  )
}

const get = (query) => request(app).get('/events').query(query).set(student.auth)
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
  day = 0

  const owner = makePerson()
  student = makePerson()

  const chess = makeClub(owner.id, 'Chess Club')
  const art = makeClub(owner.id, 'Art Club')
  const hidden = makeClub(owner.id, 'Hidden Club', 'inactive')

  for (let i = 1; i <= 9; i += 1) makeEvent(chess, `Chess Night ${i}`)
  for (let i = 1; i <= 4; i += 1) makeEvent(art, `Painting Class ${i}`)
  makeEvent(art, 'Chess Painting Mix')
  makeEvent(hidden, 'Chess Secret')
})

afterAll(() => {
  db.close()
})

describe('filter endpoint GET /events?eventName=&clubName= (A14, F7.1)', () => {
  test('filters by event name', async () => {
    const response = await get({ eventName: 'chess' })

    expect(response.status).toBe(200)
    expect(response.body.events).toHaveLength(10)
  })

  test('filters by club name', async () => {
    const response = await get({ clubName: 'art' })

    expect(response.status).toBe(200)
    expect(response.body.events).toHaveLength(5)
  })

  test('uses both filters at the same time', async () => {
    const response = await get({ eventName: 'chess', clubName: 'art' })

    expect(response.status).toBe(200)
    expect(titles(response)).toEqual(['Chess Painting Mix'])
  })

  test('empty filters return the full list', async () => {
    const response = await get({ eventName: '', clubName: '' })

    expect(response.body.events).toHaveLength(14)
  })

  test('answers 200 with an empty list when nothing matches', async () => {
    const response = await get({ eventName: 'zzz' })

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ events: [] })
  })

  test('never returns events of a deactivated club', async () => {
    const response = await get({ clubName: 'hidden' })

    expect(response.body.events).toEqual([])
  })

  test('rejects a filter longer than 100 characters', async () => {
    const eventResponse = await get({ eventName: 'a'.repeat(101) })
    const clubResponse = await get({ clubName: 'a'.repeat(101) })

    expect(eventResponse.status).toBe(400)
    expect(eventResponse.body.message).toBe('Event name filter text must be 100 characters or fewer.')
    expect(clubResponse.status).toBe(400)
    expect(clubResponse.body.message).toBe('Club name filter text must be 100 characters or fewer.')
  })

  test('rejects a filter sent twice', async () => {
    const response = await request(app).get('/events?clubName=a&clubName=b').set(student.auth)

    expect(response.status).toBe(400)
    expect(response.body.message).toBe('Club name filter text is not valid.')
  })

  test('SQL in a filter is harmless', async () => {
    const response = await get({ eventName: "'; DROP TABLE events; --" })

    expect(response.status).toBe(200)
    expect(response.body.events).toEqual([])
    expect(db.prepare('SELECT COUNT(*) AS total FROM events').get().total).toBe(15)
  })

  test('filters need a login', async () => {
    const response = await request(app).get('/events').query({ eventName: 'chess' })

    expect(response.status).toBe(401)
  })
})

describe('pagination endpoint GET /events?page= (A15, F8.1)', () => {
  test('page 1 returns the first 4 events and the page information', async () => {
    const response = await get({ page: '1' })

    expect(response.status).toBe(200)
    expect(response.body.events).toHaveLength(4)
    expect(response.body.pagination).toEqual({ page: 1, pageSize: 4, totalEvents: 14, totalPages: 4 })
  })

  test('each page returns different events, in date order', async () => {
    const one = titles(await get({ page: '1' }))
    const two = titles(await get({ page: '2' }))
    const three = titles(await get({ page: '3' }))
    const four = titles(await get({ page: '4' }))

    expect(one[0]).toBe('Chess Night 1')
    expect(two[0]).toBe('Chess Night 5')
    expect(three[0]).toBe('Chess Night 9')
    expect(four).toEqual(['Painting Class 4', 'Chess Painting Mix'])
    expect(new Set([...one, ...two, ...three, ...four]).size).toBe(14)
  })

  test('a page past the end returns the last page', async () => {
    const response = await get({ page: '99' })

    expect(response.status).toBe(200)
    expect(response.body.pagination.page).toBe(4)
    expect(response.body.events).toHaveLength(2)
  })

  test.each(['0', '-1', 'abc', '1.5', '', '1e3', '1234567'])('rejects the page number "%s"', async (page) => {
    const response = await get({ page })

    expect(response.status).toBe(400)
    expect(response.body.message).toBe('Page number is not valid.')
  })

  test('rejects a page number sent twice', async () => {
    const response = await request(app).get('/events?page=1&page=2').set(student.auth)

    expect(response.status).toBe(400)
  })

  test('without a page number every event comes back and there is no page information', async () => {
    const response = await get({})

    expect(response.body.events).toHaveLength(14)
    expect(response.body.pagination).toBe(undefined)
  })

  test('pagination works together with filters (F8.1.5)', async () => {
    const first = await get({ eventName: 'chess', page: '1' })
    const last = await get({ eventName: 'chess', page: '3' })

    expect(first.body.pagination).toEqual({ page: 1, pageSize: 4, totalEvents: 10, totalPages: 3 })
    expect(first.body.events).toHaveLength(4)
    expect(last.body.events).toHaveLength(2)
    expect(last.body.events.every((item) => /chess/i.test(item.title))).toBe(true)
  })

  test('pagination works together with a search and a filter', async () => {
    const response = await get({ search: 'painting', clubName: 'art', eventName: 'chess', page: '1' })

    expect(titles(response)).toEqual(['Chess Painting Mix'])
    expect(response.body.pagination).toEqual({ page: 1, pageSize: 4, totalEvents: 1, totalPages: 1 })
  })

  test('no matches with a page number gives page 1 of 1', async () => {
    const response = await get({ eventName: 'zzz', page: '1' })

    expect(response.body.events).toEqual([])
    expect(response.body.pagination).toEqual({ page: 1, pageSize: 4, totalEvents: 0, totalPages: 1 })
  })
})