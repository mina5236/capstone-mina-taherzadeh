// Writes system errors and login activity to the server log so an administrator can review them
// (NF1.2, NF1.3). On Render, open the service's Logs tab to read them. Passwords are never logged.
// While Jest runs, the log stays silent unless a test sets SHOW_LOGS.
function isQuiet() {
  return process.env.NODE_ENV === 'test' && !process.env.SHOW_LOGS
}

// Removes line breaks so a user cannot forge extra log lines.
function clean(value) {
  return String(value).replace(/[\r\n\t]+/g, ' ').slice(0, 120)
}

function logError(where, error) {
  if (isQuiet()) return
  console.error(`[${new Date().toISOString()}] ERROR ${clean(where)}`, error)
}

function logAuth(action, email, ip) {
  if (isQuiet()) return
  console.log(`[${new Date().toISOString()}] AUTH ${action} email=${clean(email)} ip=${clean(ip)}`)
}

module.exports = { logError, logAuth }