const express = require('express')
const users = require('../data/users')
const registrations = require('../data/registrations')
const { requireSelf } = require('../utils/requireSelf')
const { hashPassword, isValidPassword } = require('../utils/password')
const { isValidEmail, isValidFullName } = require('../utils/validators')
const clubs = require('../data/clubs')
const router = express.Router()

//viewing profile Picks only safe fields (no password hash) - viewing profile
function toPublicProfile(user) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    studentId: user.studentId,
    profilePictureUrl: user.profilePictureUrl,
    memberSince: user.createdAt
  }
}

// viewing profile Guarded by requireSelf. Loads the user and returns user, clubs (empty for now), events, points
router.get('/profile/:userId', requireSelf, (req, res) => {
  const userId = Number(req.params.userId)
  const user = users.findById(userId)

  if (!user) {
    return res.status(404).json({ message: 'User not found.' })
  }

  return res.status(200).json({
    user: toPublicProfile(user),
    clubs: clubs.listByAdmin(userId),
    events: registrations.findEventsByUser(userId),
    points: 0
  })
})

//(editing profile) name, email , password check - At least 2 characters, letters and spaces only, otherwise 400
router.put('/profile/:userId', requireSelf, (req, res) => {
  const userId = Number(req.params.userId)
  const user = users.findById(userId)

  if (!user) {
    return res.status(404).json({ message: 'User not found.' })
  }

  const { fullName, email, password } = req.body || {}
  const updates = {}

  if (fullName !== undefined) {
    const trimmedFullName = String(fullName).trim()
    if (trimmedFullName.length < 2) {
      return res.status(400).json({ message: 'Full name must be at least 2 characters long.' })
    }
    if (!isValidFullName(trimmedFullName)) {
      return res.status(400).json({ message: 'Full name can only contain letters and spaces.' })
    }
    updates.fullName = trimmedFullName
  }

  if (email !== undefined) {
    const trimmedEmail = String(email).trim().toLowerCase()
    if (!isValidEmail(trimmedEmail)) {
      return res.status(400).json({ message: 'Email must follow the format: username@domain.extension' })
    }
    const existing = users.findByEmail(trimmedEmail)
    if (existing && existing.id !== userId) {
      return res.status(409).json({ message: 'Email address is already registered.' })
    }
    updates.email = trimmedEmail
  }

  if (password) {
    if (!isValidPassword(password)) {
      return res.status(400).json({
        message:
          'Password must be at least 8 characters long and include at least one uppercase letter, one lowercase letter, and one number.'
      })
    }
    updates.passwordHash = hashPassword(password)
  }

  //Saves only the fields that changed and returns the updated user
  const updatedUser = users.updateUser(userId, updates)

  return res.status(200).json({
    message: 'Profile updated successfully.',
    user: toPublicProfile(updatedUser)
  })
})

module.exports = router
