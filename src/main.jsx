import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

const root = createRoot(document.getElementById('root'))

// Dev only: /?demo shows the year in review with made-up data, no sign-in needed.
if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('demo')) {
  Promise.all([import('./components/Wrapped.jsx'), import('./utils/demoData.js')]).then(
    ([wrapped, { demoStreaks }]) => {
      const Demo = wrapped.default
      root.render(<Demo streaks={demoStreaks()} userName="Demo User" onClose={() => window.location.reload()} />)
    },
  )
} else {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
