const { randomBytes, randomUUID } = require('crypto')
const jwt = require('jsonwebtoken')

const secret = process.env.JWT_SECRET || randomBytes(32).toString('hex')
const IDLE_LIMIT_SECONDS = 60 * 60
const revokedSessions = new Map()
const lastSeen = new Map()

function nowInSeconds() {
  return Math.floor(Date.now() / 1000)
}

function createSessionToken(user) {
  // Forget sessions that have been idle too long, so the list does not grow forever.
  for (const [id, seen] of lastSeen) {
    if (nowInSeconds() - seen > IDLE_LIMIT_SECONDS) lastSeen.delete(id)
  }

  return jwt.sign(
    { email: user.email },
    secret,
    {
      subject: String(user.id),
      issuer: 'campus-connect',
      jwtid: randomUUID(),
      expiresIn: '8h',
    }
  )
}

function verifySessionToken(token) {
  try {
    const claims = jwt.verify(token, secret, { issuer: 'campus-connect' })

    // Requiring a session id also rejects other token types signed with the same secret.
    if (!claims.jti || revokedSessions.has(claims.jti)) return null

    const now = nowInSeconds()
    const seen = lastSeen.get(claims.jti)

    if (seen !== undefined && now - seen > IDLE_LIMIT_SECONDS) {
      lastSeen.delete(claims.jti)
      return null
    }

    lastSeen.set(claims.jti, now)

    return claims
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) return null

    throw error
  }
}

function revokeSessionToken(claims) {
  const now = nowInSeconds()

  for (const [id, expiresAt] of revokedSessions) {
    if (expiresAt <= now) revokedSessions.delete(id)
  }

  revokedSessions.set(claims.jti, claims.exp)
  lastSeen.delete(claims.jti)
}

module.exports = { createSessionToken, verifySessionToken, revokeSessionToken }