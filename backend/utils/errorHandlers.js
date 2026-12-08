const { logError } = require('./logger')

// Any address that does not exist gets a short message.
function notFound(req, res) {
  res.status(404).json({ message: 'Not found.' })
}

// The real error goes to the server log (NF1.2). The user only sees a short message (NF1.1).
function errorHandler(err, req, res, next) {
  logError(`${req.method} ${String(req.originalUrl).split('?')[0]}`, err)

  if (res.headersSent) return next(err)

  const status = err.status >= 400 && err.status < 500 ? err.status : 500

  res.status(status).json({
    message: status === 500 ? 'Something went wrong. Please try again later.' : 'The request could not be processed.',
  })
}

module.exports = { notFound, errorHandler }