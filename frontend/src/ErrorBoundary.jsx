import { Component } from 'react'
import ErrorPage from './ErrorPage'

// Catches a page that crashes while it is being drawn and shows the friendly error page instead of a blank screen.
class ErrorBoundary extends Component {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error) {
    // The technical details stay in the browser console. The page never shows them (NF1.1).
    console.error('Page error:', error)
  }

  // Runs the button's action and draws the app again.
  leave = (action) => () => {
    this.setState({ hasError: false })
    action()
  }

  render() {
    if (!this.state.hasError) return this.props.children

    return (
      <ErrorPage
        onHome={this.leave(this.props.onHome)}
        onBack={this.leave(this.props.onBack)}
        onBrowse={this.leave(this.props.onBrowse)}
      />
    )
  }
}

export default ErrorBoundary