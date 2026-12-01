import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import EventsPage from '../src/EventsPage'

const student = { id: 10, fullName: 'Mina Taherzadeh', sessionToken: 'student-token' }

const welcome = {
  id: 1,
  title: 'Welcome Week',
  description: 'Meet clubs and make friends.',
  date: '2026-11-20 10:00:00',
  location: 'Main Hall',
  clubName: 'Chess Club',
  maxCapacity: 50,
  currentCount: 10,
  isRegistered: false,
  isSaved: false,
}
const quiz = { ...welcome, id: 2, title: 'Quiz Night', clubName: 'Trivia Club' }
const allEvents = [welcome, quiz]

const json = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body })

// A small fake server: GET /events filters the two events above by the ?search= text.
function mockSearchApi() {
  global.fetch = jest.fn(async (url) => {
    const link = new URL(url)

    if (link.pathname !== '/api/events') throw new Error(`Unexpected request: ${url}`)

    const words = (link.searchParams.get('search') || '').toLowerCase().split(/\s+/).filter(Boolean)
    const events = allEvents.filter((item) =>
      words.every((word) => `${item.title} ${item.clubName}`.toLowerCase().includes(word))
    )

    return json({ events, pagination: { page: 1, pageSize: 6, totalEvents: events.length, totalPages: 1 } })
  })
}

// The query string of the newest request, e.g. search=chess
const lastParams = () => new URL(global.fetch.mock.calls.at(-1)[0]).searchParams

const renderPage = (props = {}) =>
  render(<EventsPage user={student} onBack={jest.fn()} onLogout={jest.fn()} {...props} />)

const searchBox = () => screen.getByRole('searchbox', { name: 'Search events' })

async function searchFor(user, text) {
  await user.clear(searchBox())
  await user.type(searchBox(), text)
  await user.click(screen.getByRole('button', { name: 'Search' }))
}

describe('EventsPage search (F10, F17, F6.1)', () => {
  beforeEach(() => {
    mockSearchApi()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('F10: searching by event name shows only the matching events', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Quiz Night')

    await searchFor(user, 'welcome')

    await waitFor(() => expect(screen.queryByText('Quiz Night')).not.toBeInTheDocument())
    expect(screen.getByText('Welcome Week')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Results for "welcome"/ })).toBeInTheDocument()
    expect(screen.getByText('1 event found')).toBeInTheDocument()
    expect(lastParams().get('search')).toBe('welcome')
  })

  test('F6.1.1 and F6.1.2: searching by a partial club name finds its events', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Welcome Week')

    await searchFor(user, 'triv')

    await waitFor(() => expect(screen.queryByText('Welcome Week')).not.toBeInTheDocument())
    expect(screen.getByText('Quiz Night')).toBeInTheDocument()
  })

  test('F6.1.4: shows a message when no event matches', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Welcome Week')

    await searchFor(user, 'zzz')

    expect(await screen.findByText('No matching events were found for "zzz".')).toBeInTheDocument()
    expect(screen.queryByText('Welcome Week')).not.toBeInTheDocument()
    expect(screen.queryByText('Quiz Night')).not.toBeInTheDocument()
  })

  test('F6.1.5: a new search replaces the results of the old one', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Quiz Night')

    await searchFor(user, 'welcome')
    await waitFor(() => expect(screen.queryByText('Quiz Night')).not.toBeInTheDocument())

    await searchFor(user, 'quiz')
    await screen.findByText('Quiz Night')

    expect(screen.queryByText('Welcome Week')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Results for "quiz"/ })).toBeInTheDocument()
    expect(lastParams().get('search')).toBe('quiz')
  })

  test('pressing Enter in the search box also searches', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Quiz Night')

    await user.type(searchBox(), 'welcome{Enter}')

    await waitFor(() => expect(screen.queryByText('Quiz Night')).not.toBeInTheDocument())
    expect(screen.getByText('Welcome Week')).toBeInTheDocument()
  })

  test('F6.1.6 and F17: Clear empties the search box and returns the full list', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Quiz Night')

    await searchFor(user, 'welcome')
    await waitFor(() => expect(screen.queryByText('Quiz Night')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Clear' }))

    expect(await screen.findByText('Quiz Night')).toBeInTheDocument()
    expect(screen.getByText('Welcome Week')).toBeInTheDocument()
    expect(searchBox()).toHaveValue('')
    expect(lastParams().has('search')).toBe(false)
    expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /All Events/ })).toBeInTheDocument()
  })

  test('a blank search does not send any search text', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Quiz Night')
    const requestsBefore = global.fetch.mock.calls.length

    await searchFor(user, '   ')

    await waitFor(() => expect(global.fetch.mock.calls.length).toBeGreaterThan(requestsBefore))
    expect(lastParams().has('search')).toBe(false)
    expect(screen.getByText('Welcome Week')).toBeInTheDocument()
    expect(screen.getByText('Quiz Night')).toBeInTheDocument()
  })

  test('the Search button is disabled and says Searching... while the request runs', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Quiz Night')

    let finish
    global.fetch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve(json({ events: [welcome], pagination: { page: 1, pageSize: 6, totalEvents: 1, totalPages: 1 } }))
        })
    )

    await searchFor(user, 'welcome')

    expect(await screen.findByRole('button', { name: 'Searching...' })).toBeDisabled()

    finish()

    expect(await screen.findByRole('button', { name: 'Search' })).toBeEnabled()
  })

  test('shows the server message when the search is rejected', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Quiz Night')
    global.fetch.mockResolvedValueOnce(json({ message: 'Search text must be 100 characters or fewer.' }, 400))

    await searchFor(user, 'welcome')

    expect(await screen.findByText('Search text must be 100 characters or fewer.')).toBeInTheDocument()
    expect(screen.getByText('Quiz Night')).toBeInTheDocument()
  })

  test('opens with a search already applied when the dashboard sends one', async () => {
    renderPage({ initialSearch: 'triv' })

    expect(await screen.findByText('Quiz Night')).toBeInTheDocument()
    expect(screen.queryByText('Welcome Week')).not.toBeInTheDocument()
    expect(searchBox()).toHaveValue('triv')
    expect(global.fetch.mock.calls.every(([url]) => new URL(url).searchParams.get('search') === 'triv')).toBe(true)
  })
})