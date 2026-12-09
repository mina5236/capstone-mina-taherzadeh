process.env.JWT_SECRET = 'jest-session-secret-with-at-least-32-characters'

const { createSessionToken, verifySessionToken } = require('../utils/sessionToken')

const user = { id: 5, email: 'idle@test.com' }
const minutes = (count) => new Date(Date.UTC(2026, 11, 10, 10, 0, 0) + count * 60 * 1000)

describe('session expiry after inactivity (NF2.4)', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: minutes(0) })
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  test('S4: a session that stays idle for more than 1 hour ends', () => {
    const token = createSessionToken(user)
    expect(verifySessionToken(token)).not.toBeNull()

    jest.setSystemTime(minutes(61))

    expect(verifySessionToken(token)).toBeNull()
  })

  test('using the session keeps it alive past 1 hour', () => {
    const token = createSessionToken(user)

    for (const minute of [50, 100, 150]) {
      jest.setSystemTime(minutes(minute))
      expect(verifySessionToken(token)).not.toBeNull()
    }
  })

  test('the token still ends after 8 hours', () => {
    const token = createSessionToken(user)

    for (let minute = 50; minute <= 450; minute += 50) {
      jest.setSystemTime(minutes(minute))
      expect(verifySessionToken(token)).not.toBeNull()
    }

    jest.setSystemTime(minutes(481))
    expect(verifySessionToken(token)).toBeNull()
  })
})