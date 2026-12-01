process.env.DB_PATH = ':memory:'
process.env.JWT_SECRET = 'jest-session-secret-with-at-least-32-characters'

const db = require('../db/connection')
const users = require('../data/users')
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

const titles = (result) => result.events.map((item) => item.title)

let student

// 9 chess events, 4 painting events, 1 event whose name has "Chess" but whose club is "Art Club",
// and 1 event of a deactivated club. 14 events are visible. One page shows 6.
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

  const owner = makeUser()
  student = makeUser()

  const chess = makeClub(owner, 'Chess Club')
  const art = makeClub(owner, 'Art Club')
  const hidden = makeClub(owner, 'Hidden Club', 'inactive')

  for (let i = 1; i <= 9; i += 1) makeEvent(chess, `Chess Night ${i}`)
  for (let i = 1; i <= 4; i += 1) makeEvent(art, `Painting Class ${i}`)
  makeEvent(art, 'Chess Painting Mix')
  makeEvent(hidden, 'Chess Secret')
})

afterAll(() => {
  db.close()
})

describe('filter logic (F7.1)', () => {
  test('filters by event name (F7.1.1)', () => {
    const result = listEvents(student, { eventName: 'chess' })

    expect(result.events).toHaveLength(10)
    expect(result.events.every((item) => /chess/i.test(item.title))).toBe(true)
  })

  test('filters by club name (F7.1.1)', () => {
    const result = listEvents(student, { clubName: 'art' })

    expect(result.events).toHaveLength(5)
    expect(result.events.every((item) => item.clubName === 'Art Club')).toBe(true)
  })

  test('accepts partial words and ignores case', () => {
    expect(listEvents(student, { eventName: 'NIGHT' }).events).toHaveLength(9)
    expect(listEvents(student, { clubName: 'ART clu' }).events).toHaveLength(5)
  })

  test('the event name filter looks only at event names, the club name filter only at club names', () => {
    // No event is called "...art...", but one club is.
    expect(listEvents(student, { eventName: 'art' }).events).toHaveLength(0)
    expect(listEvents(student, { clubName: 'art' }).events).toHaveLength(5)

    // "Chess Painting Mix" has Chess in its name, but its club is Art Club.
    expect(titles(listEvents(student, { clubName: 'chess' }))).not.toContain('Chess Painting Mix')
    expect(titles(listEvents(student, { eventName: 'chess' }))).toContain('Chess Painting Mix')
  })

  test('two filters at the same time must both match (F7.1.2, F7.1.3)', () => {
    expect(titles(listEvents(student, { eventName: 'chess', clubName: 'art' }))).toEqual(['Chess Painting Mix'])
  })

  test('a filter with several words needs every word', () => {
    expect(listEvents(student, { eventName: 'chess night' }).events).toHaveLength(9)
    expect(listEvents(student, { eventName: 'chess painting' }).events).toHaveLength(1)
  })

  test('search and both filters can be used together', () => {
    const result = listEvents(student, { search: 'painting', eventName: 'chess', clubName: 'art' })

    expect(titles(result)).toEqual(['Chess Painting Mix'])
  })

  test('removing one filter widens the results again (F7.1.4)', () => {
    const both = listEvents(student, { eventName: 'chess', clubName: 'art' }).events
    const onlyEventName = listEvents(student, { eventName: 'chess', clubName: '' }).events
    const onlyClubName = listEvents(student, { eventName: '', clubName: 'art' }).events

    expect(both).toHaveLength(1)
    expect(onlyEventName).toHaveLength(10)
    expect(onlyClubName).toHaveLength(5)
  })

  test('with no filters the full list comes back (F7.1.5)', () => {
    expect(listEvents(student, { eventName: '', clubName: '', search: '' }).events).toHaveLength(14)
    expect(listEvents(student).events).toHaveLength(14)
  })

  test('returns an empty list when nothing matches', () => {
    expect(listEvents(student, { eventName: 'zzz' })).toEqual({ events: [] })
    expect(listEvents(student, { eventName: 'chess', clubName: 'robotics' })).toEqual({ events: [] })
  })

  test('never returns events of a deactivated club', () => {
    expect(titles(listEvents(student, { eventName: 'secret' }))).toEqual([])
    expect(titles(listEvents(student, { clubName: 'hidden' }))).toEqual([])
  })

  test('% and _ are normal characters and SQL text is harmless', () => {
    expect(listEvents(student, { eventName: '%' }).events).toHaveLength(0)
    expect(listEvents(student, { clubName: '_' }).events).toHaveLength(0)
    expect(listEvents(student, { eventName: "'; DROP TABLE events; --" }).events).toHaveLength(0)
    expect(db.prepare('SELECT COUNT(*) AS total FROM events').get().total).toBe(15)
  })
})

describe('pagination logic (F8.1)', () => {
  test('a page holds a fixed number of events and says how many there are (F8.1.1)', () => {
    const result = listEvents(student, { page: 1 })

    expect(result.events).toHaveLength(6)
    expect(result.pagination).toEqual({ page: 1, pageSize: 6, totalEvents: 14, totalPages: 3 })
  })

  test('the last page holds the rest', () => {
    const result = listEvents(student, { page: 3 })

    expect(result.events).toHaveLength(2)
    expect(result.pagination.page).toBe(3)
  })

  test('pages do not overlap and together hold every event in date order (F8.1.3)', () => {
    const everything = listEvents(student).events.map((item) => item.id)
    const pages = [1, 2, 3].flatMap((page) => listEvents(student, { page }).events.map((item) => item.id))

    expect(pages).toEqual(everything)
    expect(new Set(pages).size).toBe(14)
  })

  test('the number of pages rounds up, and a full last page does not add an empty page', () => {
    expect(listEvents(student, { page: 1 }).pagination.totalPages).toBe(3) // 14 events

    db.prepare("DELETE FROM events WHERE title IN ('Chess Night 8', 'Chess Night 9')").run() // 12 events

    expect(listEvents(student, { page: 1 }).pagination.totalPages).toBe(2)
  })

  test('a page number outside the range is moved to the nearest real page', () => {
    expect(listEvents(student, { page: 99 }).pagination.page).toBe(3)
    expect(listEvents(student, { page: 99 }).events).toHaveLength(2)
    expect(listEvents(student, { page: 0 }).pagination.page).toBe(1)
    expect(listEvents(student, { page: -5 }).pagination.page).toBe(1)
  })

  test('pagination counts only the events that match the filters (F8.1.5)', () => {
    const first = listEvents(student, { eventName: 'chess', page: 1 })
    const second = listEvents(student, { eventName: 'chess', page: 2 })

    expect(first.events).toHaveLength(6)
    expect(first.pagination).toEqual({ page: 1, pageSize: 6, totalEvents: 10, totalPages: 2 })
    expect(second.events).toHaveLength(4)
    expect(second.events.every((item) => /chess/i.test(item.title))).toBe(true)
  })

  test('pagination also works with a search', () => {
    const result = listEvents(student, { search: 'painting', page: 1 })

    expect(result.events).toHaveLength(5)
    expect(result.pagination).toEqual({ page: 1, pageSize: 6, totalEvents: 5, totalPages: 1 })
  })

  test('no matches gives page 1 of 1 with zero events', () => {
    const result = listEvents(student, { eventName: 'zzz', page: 1 })

    expect(result.events).toEqual([])
    expect(result.pagination).toEqual({ page: 1, pageSize: 6, totalEvents: 0, totalPages: 1 })
  })

  test('without a page number there is no page information', () => {
    expect(listEvents(student).pagination).toBe(undefined)
  })
})