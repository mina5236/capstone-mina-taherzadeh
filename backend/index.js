const path = require('path')
require('dotenv').config({ path: path.join(__dirname, '.env') })
const express = require('express')
const signupRoutes = require('./routes/signupRoutes')
const loginRoutes = require('./routes/loginRoutes')
const dashboardRoutes = require('./routes/dashboardRoutes')
const profileRoutes = require('./routes/profileRoutes')
const passwordResetRoutes = require('./routes/passwordResetRoutes')
const eventRoutes = require('./routes/eventsRoutes')
const clubRequestRoutes = require('./routes/clubRequestsRoutes')
const adminRoutes = require('./routes/adminRoutes')
const clubAdminRoutes = require('./routes/clubAdminRoutes')
const clubsRoutes = require('./routes/clubsRoutes')
const savedEventsRoutes = require('./routes/savedEventsRoutes')
const compression = require('compression')
const { notFound, errorHandler } = require('./utils/errorHandlers')

const app = express()
const PORT = process.env.PORT || 3001
app.disable('x-powered-by')

app.use(compression())
app.use(express.json())

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204)
  }

  next()
})

// Mirrors frontend/src/App.jsx - wires each page's routes together.
app.use('/api', signupRoutes)
app.use('/api', loginRoutes)
app.use('/api', dashboardRoutes)
app.use('/api', profileRoutes)
app.use('/api', passwordResetRoutes)
app.use('/api', eventRoutes)
app.use('/api', clubRequestRoutes)
app.use('/api', adminRoutes)
app.use('/api', clubAdminRoutes)
app.use('/api', clubsRoutes)
app.use('/api', savedEventsRoutes)
app.get('/api/health', (req, res) => {
  res.status(200).json({ status: 'OK' })
})
app.use(notFound)
app.use(errorHandler)

require('./utils/seedAdmin').seedAdmin()
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`)
})
