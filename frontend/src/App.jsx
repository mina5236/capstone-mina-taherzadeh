import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import LoginPage from './LoginPage'
import SignUpPage from './SignUpPage'
import DashboardPage from './DashboardPage'
import ProfilePage from './ProfilePage'
import EventsPage from './EventsPage'
import MyEventsPage from './MyEventsPage'
import ClubsPage from './ClubsPage'
import SavedEventsPage from './SavedEventsPage'
import ErrorBoundary from './ErrorBoundary'
import { API } from './config.js'
// Rarely used pages load only when opened, so the first page loads faster (NF4.1).
const ClubRequestPage = lazy(() => import('./ClubRequestPage'))
const AdminClubRequestsPage = lazy(() => import('./AdminClubRequestsPage'))
const AdminDashboardPage = lazy(() => import('./AdminDashboardPage'))
const AdminUsersPage = lazy(() => import('./AdminUsersPage'))
const AdminClubsPage = lazy(() => import('./AdminClubsPage'))
const AdminEventsPage = lazy(() => import('./AdminEventsPage'))
const ClubEventsPage = lazy(() => import('./ClubEventsPage'))

const PAGE_TITLES = {
  login: 'Log In',
  signup: 'Sign Up',
  dashboard: 'Dashboard',
  profile: 'My Profile',
  events: 'Campus Events',
  eventDetails: 'Event Details',
  myEvents: 'My Registered Events',
  savedEvents: 'My Wish List',
  clubs: 'Browse Clubs',
  clubRequest: 'Request a Club',
  manageEvents: 'Manage My Events',
  adminDashboard: 'Admin Panel',
  adminRequests: 'Club Requests',
  adminUsers: 'Manage Users',
  adminClubs: 'Manage Clubs',
  adminEvents: 'Manage Events',
}

const SAVED_SESSION = 'campusConnectSession'

function loadSavedSession() {
  try {
    return JSON.parse(sessionStorage.getItem(SAVED_SESSION)) || {}
  } catch {
    return {}
  }
}

function AppContent() {
  const [currentUser, setCurrentUser] = useState(() => loadSavedSession().user || null)
  const resetToken = new URLSearchParams(window.location.search).get('resetToken')
  const [view, setView] = useState(() => loadSavedSession().view || 'dashboard')
  const [selectedEventId, setSelectedEventId] = useState(null)
  const [eventOrigin, setEventOrigin] = useState('dashboard')
  const [eventsSearch, setEventsSearch] = useState('')
  // Remembers the page the user was on before this one, for the error page's Go Back button.
  const previousView = useRef('dashboard')

  useEffect(() => {
    const leavingView = view
    return () => {
      previousView.current = leavingView
    }
  }, [view])

  // Each page gets its own title, so screen readers announce the new page (WCAG 2.4.2).
  useEffect(() => {
    const key = currentUser ? view : view === 'signup' ? 'signup' : 'login'
    document.title = `${PAGE_TITLES[key] || 'Campus Connect'} | Campus Connect`
  }, [view, currentUser])

  // Keeps the user logged in and on the same page after a browser refresh.
  useEffect(() => {
    try {
      if (currentUser) {
        const savedView = view === 'eventDetails' ? 'events' : view
        sessionStorage.setItem(SAVED_SESSION, JSON.stringify({ user: currentUser, view: savedView }))
      } else if (view === 'signup') {
        sessionStorage.setItem(SAVED_SESSION, JSON.stringify({ view: 'signup' }))
      } else {
        sessionStorage.removeItem(SAVED_SESSION)
      }
    } catch {
      // storage can be blocked; the app still works without it
    }
  }, [currentUser, view])

  const openEvent = (eventId, origin) => {
    setEventOrigin(origin)
    setSelectedEventId(eventId)
    setView('eventDetails')
  }

  const handleLoginSuccess = (user) => {
    setCurrentUser(user)
    setView('dashboard')
  }

  const handleLogout = () => {
    if (currentUser?.sessionToken) {
      // Best effort: the user is logged out locally even if this request fails.
      void (async () => {
        try {
          await fetch(`${API}/logout`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${currentUser.sessionToken}` },
          })
        } catch {
          // ignored on purpose
        }
      })()
    }

    setCurrentUser(null)
    setView('dashboard')
  }

  const handleProfileUpdated = (updatedUser) => {
    setCurrentUser((prev) => ({ ...prev, ...updatedUser }))
  }

  const clearResetToken = () => {
    window.history.replaceState({}, '', window.location.pathname)
  }
  const renderPage = () => {
  if (currentUser) {
    if (view === 'profile') {
      return <ProfilePage user={currentUser} onBack={() => setView('dashboard')} onLogout={handleLogout} onProfileUpdated={handleProfileUpdated}/>
    }

    if (view === 'events') {
      return (
        <EventsPage
          user={currentUser}
          initialSearch={eventsSearch}
          onBack={() => {
            setEventsSearch('')
            setView('dashboard')
          }}
          onLogout={handleLogout}
        />
      )
    }

    if (view === 'eventDetails') {
      return (
        <EventsPage
          user={currentUser}
          initialEventId={selectedEventId}
          onBack={() => setView(eventOrigin)}
          onLogout={handleLogout}
        />
      )
    }

    if (view === 'myEvents') {
      return <MyEventsPage user={currentUser} onBack={() => setView('dashboard')} onBrowse={() => setView('events')} onLogout={handleLogout}/>
    }

    if (view === 'clubRequest') {
      return <ClubRequestPage user={currentUser} onBack={() => setView('dashboard')} onLogout={handleLogout} />
      }
      
    if (view === 'manageEvents') {
      return <ClubEventsPage user={currentUser} onBack={() => setView('dashboard')} onLogout={handleLogout} />
    }
    
    if (view === 'adminDashboard') {
      return <AdminDashboardPage user={currentUser} onBack={() => setView('dashboard')} onLogout={handleLogout} onNavigate={setView} />
    }

    if (view === 'adminRequests') {
      return <AdminClubRequestsPage user={currentUser} onBack={() => setView('adminDashboard')} onLogout={handleLogout} />
    }

    if (view === 'adminUsers') {
      return <AdminUsersPage user={currentUser} onBack={() => setView('adminDashboard')} onLogout={handleLogout} />
    }

    if (view === 'adminClubs') {
      return <AdminClubsPage user={currentUser} onBack={() => setView('adminDashboard')} onLogout={handleLogout} />
    }

    if (view === 'clubs') {
      return (
        <ClubsPage
          user={currentUser}
          onBack={() => setView('dashboard')}
          onOpenEvent={(eventId) => openEvent(eventId, 'clubs')}
          onLogout={handleLogout}
        />
      )
    }

    if (view === 'adminEvents') {
      return <AdminEventsPage user={currentUser} onBack={() => setView('adminDashboard')} onLogout={handleLogout} />
    }

    if (view === 'savedEvents') {
      return (
        <SavedEventsPage
          user={currentUser}
          onBack={() => setView('dashboard')}
          onBrowse={() => setView('events')}
          onOpenEvent={(eventId) => openEvent(eventId, 'savedEvents')}
          onLogout={handleLogout}
        />
      )
    }

    return (
      <DashboardPage
        user={currentUser}
        onLogout={handleLogout}
        onNavigate={(target, eventId, search) => {
          if (target === 'eventDetails') {
            openEvent(eventId, 'dashboard')
          } else {
            setEventsSearch(target === 'events' ? search || '' : '')
            setView(target)
          }
        }}
      />
    )
  }

  if (view === 'signup') {
    return <SignUpPage onBackToLogin={() => setView('login')} />
  }

  return (
    <LoginPage
      onLoginSuccess={handleLoginSuccess}
      onCreateAccount={() => setView('signup')}
      resetToken={resetToken}
      onResetTokenCleared={clearResetToken}
    />
  )
}

return (
    <ErrorBoundary
      onHome={() => setView('dashboard')}
      onBack={() => setView(previousView.current)}
      onBrowse={() => setView('events')}
    >
      {renderPage()}
    </ErrorBoundary>
  )
}

function App() {
  return (
    <Suspense fallback={<p className="page-loading" role="status">Loading...</p>}>
      <AppContent />
    </Suspense>
  )
}

export default App
