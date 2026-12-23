import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

const root = createRoot(document.getElementById('root'))

// Dev only: /?demo shows the app with made-up data, no sign-in needed
// (/?demo#wrapped opens straight into the year in review).
if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('demo')) {
  import('./DemoApp.jsx').then((mod) => {
    const Demo = mod.default
    root.render(<Demo />)
  })
} else {
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
