import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import EventsPage from '../src/EventsPage'

const student = { id: 10, fullName: 'Mina Taherzadeh', sessionToken: 'student-token' }

const make = (id, title, clubName) => ({
  id,
  title,
  description: 'Description',
  date: `2030-01-0${id} 10:00:00`,
  location: 'Main Hall',
  clubName,
  maxCapacity: 50,
  currentCount: 0,
  isRegistered: false,
  isSaved: false,
})

const allEvents = [
  make(1, 'Chess Night', 'Chess Club'),
  make(2, 'Chess Workshop', 'Chess Club'),
  make(3, 'Painting Class', 'Art Club'),
  make(4, 'Chess Painting Mix', 'Art Club'),
  make(5, 'Robot Day', 'Robotics Society'),
]

const PAGE_SIZE = 2 // pages: [1, 2] [3, 4] [5]

const json = (body, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => body })

const matches = (text, words) => words.every((word) => text.toLowerCase().includes(word))
const wordsOf = (text) => (text || '').toLowerCase().split(/\s+/).filter(Boolean)

// A small fake server: it filters, searches and cuts the list into pages of 2, like the real one does with 6.
function mockEventsApi() {
  global.fetch = jest.fn(async (url) => {
    const link = new URL(url)

    if (link.pathname !== '/api/events') throw new Error(`Unexpected request: ${url}`)

    const get = (name) => link.searchParams.get(name)
    const found = allEvents.filter(
      (item) =>
        matches(`${item.title} ${item.clubName}`, wordsOf(get('search'))) &&
        matches(item.title, wordsOf(get('eventName'))) &&
        matches(item.clubName, wordsOf(get('clubName')))
    )

    const totalPages = Math.max(Math.ceil(found.length / PAGE_SIZE), 1)
    const page = Math.min(Math.max(Number(get('page')) || 1, 1), totalPages)
    const events = found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

    return json({ events, pagination: { page, pageSize: PAGE_SIZE, totalEvents: found.length, totalPages } })
  })
}

// The query string of the newest request, e.g. clubName=art&page=1
const lastParams = () => new URL(global.fetch.mock.calls.at(-1)[0]).searchParams

// Filters update by themselves after a short pause, so waiting needs a little more time.
const settled = (check) => waitFor(check, { timeout: 3000 })

const renderPage = () => render(<EventsPage user={student} onBack={jest.fn()} onLogout={jest.fn()} />)

const eventNameBox = () => screen.getByRole('textbox', { name: 'Filter by event name' })
const clubNameBox = () => screen.getByRole('textbox', { name: 'Filter by club name' })
const nextButton = () => screen.getByRole('button', { name: /next/i })
const previousButton = () => screen.getByRole('button', { name: /previous/i })

describe('EventsPage filters (F11, F17, F7.1)', () => {
  beforeEach(() => {
    mockEventsApi()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('F11: typing a club name filters the list by itself (F7.1.1, F7.1.6)', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chess Night')

    await user.type(clubNameBox(), 'art')

    await settled(() => expect(screen.queryByText('Chess Night')).not.toBeInTheDocument())
    expect(screen.getByText('Painting Class')).toBeInTheDocument()
    expect(screen.getByText('Chess Painting Mix')).toBeInTheDocument()
    expect(screen.queryByText('Robot Day')).not.toBeInTheDocument()
    expect(screen.getByText('2 events found')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Filtered Events/ })).toBeInTheDocument()
    expect(lastParams().get('clubName')).toBe('art')
  })

  test('typing an event name filters the list by event name (F7.1.1)', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chess Night')

    await user.type(eventNameBox(), 'painting')

    await settled(() => expect(screen.queryByText('Chess Night')).not.toBeInTheDocument())
    expect(screen.getByText('Painting Class')).toBeInTheDocument()
    expect(screen.getByText('Chess Painting Mix')).toBeInTheDocument()
    expect(lastParams().get('eventName')).toBe('painting')
  })

  test('two filters at the same time show only the events that match both (F7.1.2, F7.1.3)', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chess Night')

    await user.type(eventNameBox(), 'chess')
    await user.type(clubNameBox(), 'art')

    await settled(() => expect(screen.getByText('1 event found')).toBeInTheDocument())
    expect(screen.getByText('Chess Painting Mix')).toBeInTheDocument()
    expect(screen.queryByText('Chess Night')).not.toBeInTheDocument()
    expect(screen.queryByText('Painting Class')).not.toBeInTheDocument()
    expect(lastParams().get('eventName')).toBe('chess')
    expect(lastParams().get('clubName')).toBe('art')
    expect(screen.getByRole('button', { name: 'Remove event name filter chess' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove club name filter art' })).toBeInTheDocument()
  })

  test('a filter can be combined with a search', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chess Night')

    await user.type(screen.getByRole('searchbox', { name: 'Search events' }), 'painting')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await settled(() => expect(screen.queryByText('Chess Night')).not.toBeInTheDocument())

    await user.type(eventNameBox(), 'chess')

    await settled(() => expect(screen.getByText('1 event found')).toBeInTheDocument())
    expect(screen.getByText('Chess Painting Mix')).toBeInTheDocument()
    expect(lastParams().get('search')).toBe('painting')
    expect(lastParams().get('eventName')).toBe('chess')
  })

  test('F7.1.4: removing one filter keeps the other one', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chess Night')
    await user.type(eventNameBox(), 'chess')
    await user.type(clubNameBox(), 'art')
    await settled(() => expect(screen.getByText('1 event found')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Remove club name filter art' }))

    await settled(() => expect(screen.getByText('3 events found')).toBeInTheDocument())
    expect(screen.getByText('Chess Night')).toBeInTheDocument()
    expect(clubNameBox()).toHaveValue('')
    expect(eventNameBox()).toHaveValue('chess')
    expect(lastParams().has('clubName')).toBe(false)
    expect(lastParams().get('eventName')).toBe('chess')
    expect(screen.queryByRole('button', { name: /Remove club name filter/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remove event name filter chess' })).toBeInTheDocument()
  })

  test('F17 and F7.1.5: Reset all clears the search and the filters and returns the full list', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chess Night')
    await user.type(screen.getByRole('searchbox', { name: 'Search events' }), 'chess')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await user.type(clubNameBox(), 'art')
    await settled(() => expect(screen.getByText('1 event found')).toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Reset all' }))

    await settled(() => expect(screen.getByText('Page 1 of 3')).toBeInTheDocument())
    expect(screen.getByText('Chess Night')).toBeInTheDocument()
    expect(screen.getByRole('searchbox', { name: 'Search events' })).toHaveValue('')
    expect(eventNameBox()).toHaveValue('')
    expect(clubNameBox()).toHaveValue('')
    expect(lastParams().has('search')).toBe(false)
    expect(lastParams().has('eventName')).toBe(false)
    expect(lastParams().has('clubName')).toBe(false)
    expect(screen.getByRole('heading', { name: /All Events/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reset all' })).not.toBeInTheDocument()
  })

  test('shows a message when no event matches the filters', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chess Night')

    await user.type(eventNameBox(), 'zzz')

    expect(await screen.findByText('No matching events were found for these filters.', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Event pages' })).not.toBeInTheDocument()
  })

  test('shows the server message when a filter is rejected', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chess Night')
    global.fetch.mockResolvedValueOnce(json({ message: 'Club name filter text must be 100 characters or fewer.' }, 400))

    await user.type(clubNameBox(), 'art')

    expect(
      await screen.findByText('Club name filter text must be 100 characters or fewer.', {}, { timeout: 3000 })
    ).toBeInTheDocument()
  })
})

describe('EventsPage pagination (F12, F8.1)', () => {
  beforeEach(() => {
    mockEventsApi()
  })

  afterEach(() => {
    jest.restoreAllMocks()
  })

  test('F8.1.1, F8.1.2 and F8.1.4: the first page shows its events, page controls and the page number', async () => {
    renderPage()

    expect(await screen.findByText('Chess Night')).toBeInTheDocument()
    expect(screen.getByText('Chess Workshop')).toBeInTheDocument()
    expect(screen.queryByText('Painting Class')).not.toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Event pages' })).toBeInTheDocument()
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
    expect(previousButton()).toBeDisabled()
    expect(nextButton()).toBeEnabled()
    expect(lastParams().get('page')).toBe('1')
  })

  test('F12 and F8.1.3: Next shows the next page and Previous goes back', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chess Night')

    await user.click(nextButton())

    expect(await screen.findByText('Painting Class')).toBeInTheDocument()
    expect(screen.getByText('Chess Painting Mix')).toBeInTheDocument()
    expect(screen.queryByText('Chess Night')).not.toBeInTheDocument()
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument()
    expect(lastParams().get('page')).toBe('2')
    expect(previousButton()).toBeEnabled()

    await user.click(previousButton())

    expect(await screen.findByText('Chess Night')).toBeInTheDocument()
    expect(screen.queryByText('Painting Class')).not.toBeInTheDocument()
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument()
    expect(lastParams().get('page')).toBe('1')
  })

  test('the last page shows the rest and Next is disabled', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chess Night')

    await user.click(nextButton())
    await screen.findByText('Page 2 of 3')
    await user.click(nextButton())

    expect(await screen.findByText('Robot Day')).toBeInTheDocument()
    expect(screen.getByText('Page 3 of 3')).toBeInTheDocument()
    expect(screen.queryByText('Painting Class')).not.toBeInTheDocument()
    expect(nextButton()).toBeDisabled()
    expect(previousButton()).toBeEnabled()
  })

  test('F8.1.5: pagination works with a filter', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chess Night')

    await user.type(eventNameBox(), 'chess') // 3 matches: 2 on page 1, 1 on page 2
    await settled(() => expect(screen.getByText('3 events found')).toBeInTheDocument())
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument()

    await user.click(nextButton())

    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument()
    expect(screen.getByText('Chess Painting Mix')).toBeInTheDocument()
    expect(screen.queryByText('Chess Night')).not.toBeInTheDocument()
    expect(lastParams().get('eventName')).toBe('chess')
    expect(lastParams().get('page')).toBe('2')
    expect(nextButton()).toBeDisabled()
  })

  test('F8.1.5: pagination works with a search', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chess Night')

    await user.type(screen.getByRole('searchbox', { name: 'Search events' }), 'chess')
    await user.click(screen.getByRole('button', { name: 'Search' }))
    await screen.findByText('Page 1 of 2')
    await user.click(nextButton())

    expect(await screen.findByText('Page 2 of 2')).toBeInTheDocument()
    expect(lastParams().get('search')).toBe('chess')
    expect(lastParams().get('page')).toBe('2')
  })

  test('a new search or filter starts again at page 1', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chess Night')
    await user.click(nextButton())
    await screen.findByText('Page 2 of 3')

    await user.type(screen.getByRole('searchbox', { name: 'Search events' }), 'chess')
    await user.click(screen.getByRole('button', { name: 'Search' }))

    expect(await screen.findByText('Page 1 of 2')).toBeInTheDocument()
    expect(lastParams().get('page')).toBe('1')
  })

  test('Reset all returns to page 1 of the full list', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chess Night')
    await user.type(eventNameBox(), 'chess')
    await settled(() => expect(screen.getByText('Page 1 of 2')).toBeInTheDocument())
    await user.click(nextButton())
    await screen.findByText('Page 2 of 2')

    await user.click(screen.getByRole('button', { name: 'Reset all' }))

    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument()
    expect(screen.getByText('Chess Night')).toBeInTheDocument()
  })

  test('the page buttons are disabled while a page is loading', async () => {
    const user = userEvent.setup()
    renderPage()
    await screen.findByText('Chess Night')

    let finish
    global.fetch.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () =>
            resolve(json({ events: [allEvents[2], allEvents[3]], pagination: { page: 2, pageSize: 2, totalEvents: 5, totalPages: 3 } }))
        })
    )

    await user.click(nextButton())

    expect(nextButton()).toBeDisabled()
    expect(previousButton()).toBeDisabled()

    finish()

    expect(await screen.findByText('Painting Class')).toBeInTheDocument()
    expect(nextButton()).toBeEnabled()
  })
})