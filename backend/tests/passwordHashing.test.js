const crypto = require('crypto')
const { hashPassword, verifyPassword, isLegacyHash } = require('../utils/password')

describe('password hashing (NF2.3)', () => {
  test('S3: the stored value is a salted hash, not the password', () => {
    const stored = hashPassword('Password1')

    expect(stored).toMatch(/^scrypt\$/)
    expect(stored).not.toContain('Password1')
  })

  test('the same password gets a different hash each time', () => {
    expect(hashPassword('Password1')).not.toBe(hashPassword('Password1'))
  })

  test('a correct password verifies and a wrong password does not', () => {
    const stored = hashPassword('Password1')

    expect(verifyPassword('Password1', stored)).toBe(true)
    expect(verifyPassword('WrongPass1', stored)).toBe(false)
  })

  test('an older SHA-256 hash still verifies', () => {
    const legacy = crypto.createHash('sha256').update('Password1').digest('hex')

    expect(isLegacyHash(legacy)).toBe(true)
    expect(verifyPassword('Password1', legacy)).toBe(true)
    expect(verifyPassword('WrongPass1', legacy)).toBe(false)
  })
})