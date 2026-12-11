# Backend

## Setup

Create `backend/.env` with:

```
ADMIN_EMAIL=platform admin login email
ADMIN_PASSWORD=platform admin password
JWT_SECRET=long random string
BREVO_API_KEY=Brevo API key (password reset emails)
BREVO_SENDER_EMAIL=sender address verified in Brevo
FRONTEND_URL=http://localhost:5173
DB_PATH=optional, defaults to backend/db/campusconnect.db
```

On Render, set the same variables plus `NODE_VERSION`. Render sets the port itself.

## Run

```bash
npm install
npm start      # http://localhost:3001/api
npm test
```

Check it is running: http://localhost:3001/api/health returns `{"status":"OK"}`.
