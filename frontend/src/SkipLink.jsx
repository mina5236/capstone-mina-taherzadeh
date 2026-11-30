// Lets keyboard and screen reader users jump past the header to the page content.
function SkipLink() {
  const jump = (e) => {
    e.preventDefault()
    const main = document.querySelector('main')

    if (main) {
      main.setAttribute('tabindex', '-1')
      main.focus()
    }
  }

  return (
    <a href="#main" className="skip-link" onClick={jump}>
      Skip to main content
    </a>
  )
}

export default SkipLink