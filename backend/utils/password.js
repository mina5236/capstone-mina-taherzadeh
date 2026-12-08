const crypto = require('crypto')

const PREFIX = 'scrypt'

// Stores a password as "scrypt$salt$hash". The random salt means two people with the same
// password get different hashes, and the plain password can never be read back (NF2.3).
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex')
  const hash = crypto.scryptSync(password, salt, 64).toString('hex')
  return `${PREFIX}$${salt}$${hash}`
}

function isLegacyHash(stored) {
  return !String(stored).startsWith(`${PREFIX}$`)
}

function sameText(a, b) {
  const first = Buffer.from(a)
  const second = Buffer.from(b)
  return first.length === second.length && crypto.timingSafeEqual(first, second)
}

function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false

  if (isLegacyHash(stored)) {
    return sameText(crypto.createHash('sha256').update(password).digest('hex'), stored)
  }

  const [, salt, hash] = stored.split('$')

  if (!salt || !hash) return false

  return sameText(crypto.scryptSync(password, salt, 64).toString('hex'), hash)
}

function isValidPassword(password) {
  const value = String(password)

  if (value.length < 8) return false
  if (!/[A-Z]/.test(value)) return false
  if (!/[a-z]/.test(value)) return false
  if (!/\d/.test(value)) return false

  return true
}

module.exports = { hashPassword, verifyPassword, isLegacyHash, isValidPassword }