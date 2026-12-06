process.env.DB_PATH = ':memory:'
process.env.JWT_SECRET = 'jest-session-secret-with-at-least-32-characters'

const db = require('../db/connection')
const users = require('../data/users')
const registrations = require('../data/registrations')
const { listEvents } = require('../data/events')

let counter = 0

function makeUser() {
  counter += 1
  return users.insertUser({
    fullName: `Student ${counter}`,
    email: `s${counter}@test.com`,
    studentId: String(counter).padStart(8, '0'),
    passwordHash: 'not-used-in-these-tests',
  }).id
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

const titles = (result) => result.events.map((item) => item.title)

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

  const owner = makeUser()
  student = makeUser()

  const chess = makeClub(owner, 'Chess Club')
  const art = makeClub(owner, 'Art Club')
  const robotics = makeClub(owner, 'Robotics Society')
  const hidden = makeClub(owner, 'Secret Chess Club', 'inactive')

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

describe('search logic (F6.1)', () => {
  test('finds events by event name (F6.1.1)', () => {
    expect(titles(listEvents(student, { search: 'Painting' }))).toEqual(['Painting Night'])
  })

  test('finds events by club name (F6.1.1)', () => {
    expect(titles(listEvents(student, { search: 'Robotics' }))).toEqual(['Robot Build Day'])
  })

  test('an event matches when the keyword is in its name or in its club name', () => {
    // "Beginner Lessons" does not contain "chess", but its club is "Chess Club".
    expect(titles(listEvents(student, { search: 'chess' }))).toEqual([
      'Chess Tournament',
      'Beginner Lessons',
      'Chess and Art Mix',
    ])
  })

  test('accepts partial keywords (F6.1.2)', () => {
    expect(titles(listEvents(student, { search: 'ches' }))).toEqual([
      'Chess Tournament',
      'Beginner Lessons',
      'Chess and Art Mix',
    ])
    expect(titles(listEvents(student, { search: 'paint' }))).toEqual(['Painting Night'])
    // The keyword can also be in the middle of a word.
    expect(titles(listEvents(student, { search: 'ainting' }))).toEqual(['Painting Night'])
  })

  test('ignores upper and lower case', () => {
    const lower = titles(listEvents(student, { search: 'chess' }))

    expect(titles(listEvents(student, { search: 'CHESS' }))).toEqual(lower)
    expect(titles(listEvents(student, { search: 'cHeSs' }))).toEqual(lower)
  })

  test('ignores spaces around the keyword', () => {
    expect(titles(listEvents(student, { search: '   painting   ' }))).toEqual(['Painting Night'])
  })

  test('every word must match, so more words give fewer results', () => {
    expect(titles(listEvents(student, { search: 'chess art' }))).toEqual(['Chess and Art Mix'])
  })

  test('a keyword in a club name returns every event of the clubs that match', () => {
    expect(titles(listEvents(student, { search: 'club' }))).toEqual([
      'Chess Tournament',
      'Beginner Lessons',
      'Painting Night',
      'Chess and Art Mix',
    ])
  })

  test('returns an empty list when nothing matches (F6.1.4)', () => {
    expect(listEvents(student, { search: 'zzzz' })).toEqual({ events: [] })
  })

  test('only searches names, not descriptions', () => {
    // Every description contains the word "description".
    expect(titles(listEvents(student, { search: 'description' }))).toEqual([])
  })

  test('an empty or blank search returns the full list (F6.1.6)', () => {
    const all = titles(listEvents(student))

    expect(all).toHaveLength(5)
    expect(titles(listEvents(student, { search: '' }))).toEqual(all)
    expect(titles(listEvents(student, { search: '    ' }))).toEqual(all)
  })

  test('a new search gives new results and does not depend on the one before (F6.1.5)', () => {
    const first = titles(listEvents(student, { search: 'painting' }))
    const second = titles(listEvents(student, { search: 'robot' }))

    expect(first).toEqual(['Painting Night'])
    expect(second).toEqual(['Robot Build Day'])
  })

  test('never returns events of a deactivated club', () => {
    expect(titles(listEvents(student, { search: 'secret' }))).toEqual([])
    expect(titles(listEvents(student, { search: 'chess' }))).not.toContain('Secret Chess Night')
  })

  test('% and _ are normal characters, not wildcards', () => {
    expect(titles(listEvents(student, { search: '%' }))).toEqual([])
    expect(titles(listEvents(student, { search: '_' }))).toEqual([])
    expect(titles(listEvents(student, { search: 'Ch_ss' }))).toEqual([])
  })

  test('SQL text in the keyword is only searched for, never run', () => {
    expect(titles(listEvents(student, { search: "x' OR '1'='1" }))).toEqual([])
    expect(titles(listEvents(student, { search: "'; DROP TABLE events; --" }))).toEqual([])
    expect(db.prepare('SELECT COUNT(*) AS total FROM events').get().total).toBe(6)
  })

  test('each result shows the registration status of the student who searched', () => {
    const tournament = db.prepare("SELECT event_id FROM events WHERE title = 'Chess Tournament'").get().event_id
    registrations.registerUser(student, tournament)

    const mine = listEvents(student, { search: 'chess' }).events
    const other = listEvents(makeUser(), { search: 'chess' }).events

    expect(mine.find((item) => item.title === 'Chess Tournament').isRegistered).toBe(true)
    expect(other.find((item) => item.title === 'Chess Tournament').isRegistered).toBe(false)
  })

  test('with a page number, the page information counts only the matches (F8.1.5)', () => {
    const result = listEvents(student, { search: 'chess', page: 1 })

    expect(result.events).toHaveLength(3)
    expect(result.pagination).toEqual({ page: 1, pageSize: 4, totalEvents: 3, totalPages: 1 })
  })
})