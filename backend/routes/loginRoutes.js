const express = require('express')
const users = require('../data/users')
const { hashPassword, verifyPassword, isLegacyHash } = require('../utils/password')
const { createSessionToken, verifySessionToken, revokeSessionToken } = require('../utils/sessionToken')
const { logAuth } = require('../utils/logger')

const router = express.Router()

// Mirrors frontend/src/LoginPage.jsx
router.post('/login', (req, res) => {
  const { email, password } = req.body || {}

  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({
      message: 'Email and password are required.'
    })
  }

  if (!email || !password) {
    return res.status(400).json({
      message: 'Email and password are required.'
    })
  }

  const trimmedEmail = String(email).trim().toLowerCase()
  const user = users.findByEmail(trimmedEmail)

  if (!user) {
    logAuth('login_failed', trimmedEmail, req.ip)
    return res.status(401).json({
      message: 'Invalid email or password.'
    })
  }

  if (!verifyPassword(password, user.passwordHash)) {
    logAuth('login_failed', trimmedEmail, req.ip)
    return res.status(401).json({
      message: 'Invalid email or password.'
    })
  }

  if (user.isActive === false) {
    logAuth('login_blocked_deactivated', trimmedEmail, req.ip)
    return res.status(403).json({
      message: 'This account has been deactivated. Please contact an administrator.'
    })
  }

  logAuth('login_success', trimmedEmail, req.ip)
  // Accounts created before salted hashing are upgraded the first time they log in.
  if (isLegacyHash(user.passwordHash)) {
    users.updateUser(user.id, { passwordHash: hashPassword(password) })
  }
  users.updateLastLogin(user.id)
  const token = createSessionToken(user)

  return res.status(200).json({
    message: 'Login successful.',
    token,
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      studentId: user.studentId,
      role: user.role
    }
  })
})

router.post('/logout', (req, res) => {
  const match = /^Bearer (.+)$/.exec(req.get('Authorization') || '')
  const claims = match ? verifySessionToken(match[1]) : null

  if (!claims) {
    return res.status(401).json({
      message: 'Invalid or expired session.'
    })
  }

  revokeSessionToken(claims)
  logAuth('logout', claims.email, req.ip)

  return res.status(200).json({
    message: 'Logged out.'
  })
})

module.exports = router
