import './ErrorPage.css'

// The friendly "Something went wrong" page from the mockup. It never shows technical details (NF1.1).
function ErrorPage({ onHome, onBack, onBrowse }) {
  return (
    <div className="error-page">
      <header className="error-header">
        <span className="error-logo" aria-hidden="true">🎪</span>
        <div>
          <p className="error-brand">Campus Connect ✨</p>
          <p className="error-tag">Find Your Community 🌈</p>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="error-main">
        <div className="error-art" aria-hidden="true">😵</div>

        <div role="alert">
          <h1>
            Oops! <span aria-hidden="true">😱</span> Something Went Wrong
          </h1>
          <p className="error-text">
            Even the best events have hiccups! Our team is on it faster than free pizza! <span aria-hidden="true">🍕</span>
          </p>
        </div>

        <section className="error-card">
          <button type="button" className="error-btn error-btn-main" onClick={onHome}>
            <span aria-hidden="true">🏠</span> Go to Home
          </button>
          <button type="button" className="error-btn error-btn-pink" onClick={onBack}>
            <span aria-hidden="true">⬅️</span> Go Back
          </button>
          <button type="button" className="error-btn error-btn-purple" onClick={onBrowse}>
            <span aria-hidden="true">🔍</span> Browse Events
          </button>
        </section>
      </main>
    </div>
  )
}

export default ErrorPage