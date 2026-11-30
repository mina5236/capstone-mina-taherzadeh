import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import SkipLink from './SkipLink.jsx'
import { API } from './config.js'
import './accessibility.css'
import './responsive.css'

// Wakes the sleeping Render server while the login page is loading, so the first login is not slow.
fetch(`${API}/health`).catch(() => {})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <SkipLink />
    <App />
  </StrictMode>,
)