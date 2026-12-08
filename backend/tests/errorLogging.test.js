process.env.DB_PATH = ':memory:'
process.env.JWT_SECRET = 'jest-session-secret-with-at-least-32-characters'

const express = require('express')
const request = require('supertest')
const app = require('./testApp')
const db = require('../db/connection')
const users = require('../data/users')
const { hashPassword } = require('../utils/password')
const { errorHandler } = require('../utils/errorHandlers')

let errorSpy
let logSpy

beforeAll(() => {
  users.insertUser({
    fullName: 'Log Tester',
    email: 'log@test.com',
    studentId: '00000001',
    passwordHash: hashPassword('Password1'),
  })
})

beforeEach(() => {
  process.env.SHOW_LOGS = '1'
  errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
  logSpy = jest.spyOn(console, 'log').mockImplementation(() => {})
})

afterEach(() => {
  delete process.env.SHOW_LOGS
  errorSpy.mockRestore()
  logSpy.mockRestore()
})

afterAll(() => {
  db.close()
})

const loggedLines = () => logSpy.mock.calls.map((call) => call[0]).join('\n')

describe('error logging (NF1.1, NF1.2)', () => {
  test('A16: an invalid API call is logged and the user sees only a short message', async () => {
    const response = await request(app).post('/login').set('Content-Type', 'application/json').send('{bad')

    expect(response.status).toBe(400)
    expect(response.body).toEqual({ message: 'The request could not be processed.' })
    expect(errorSpy).toHaveBeenCalledTimes(1)
    expect(errorSpy.mock.calls[0][0]).toContain('POST /login')
  })

  test('a crash inside a route is logged in full, but the user sees no technical details', async () => {
    const crashApp = express()
    crashApp.get('/boom', () => {
      throw new Error('secret path C:\\data\\campus.db')
    })
    crashApp.use(errorHandler)

    const response = await request(crashApp).get('/boom')

    expect(response.status).toBe(500)
    expect(response.body).toEqual({ message: 'Something went wrong. Please try again later.' })
    expect(JSON.stringify(response.body)).not.toContain('campus.db')
    expect(errorSpy.mock.calls[0][1].message).toContain('campus.db')
  })

  test('an address that does not exist returns a short not-found message', async () => {
    const response = await request(app).get('/does-not-exist')

    expect(response.status).toBe(404)
    expect(response.body).toEqual({ message: 'Not found.' })
  })
})

describe('login activity log (NF1.3)', () => {
  test('a successful login is logged without the password', async () => {
    await request(app).post('/login').send({ email: 'log@test.com', password: 'Password1' })

    expect(loggedLines()).toContain('AUTH login_success email=log@test.com')
    expect(loggedLines()).not.toContain('Password1')
  })

  test('a failed login is logged without the password', async () => {
    await request(app).post('/login').send({ email: 'log@test.com', password: 'WrongPass1' })
    await request(app).post('/login').send({ email: 'nobody@test.com', password: 'WrongPass1' })

    expect(loggedLines()).toContain('AUTH login_failed email=log@test.com')
    expect(loggedLines()).toContain('AUTH login_failed email=nobody@test.com')
    expect(loggedLines()).not.toContain('WrongPass1')
  })
})