import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import SkipLink from './SkipLink.jsx'
import './accessibility.css'
import './responsive.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <SkipLink />
    <App />
  </StrictMode>,
)
