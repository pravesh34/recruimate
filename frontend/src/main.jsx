import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// Card spotlight: track the pointer over whichever .card it is on (one rAF per frame at most).
let frame = 0
window.addEventListener(
  'pointermove',
  (event) => {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      const card = event.target instanceof Element ? event.target.closest('.card') : null
      if (!card) return
      const rect = card.getBoundingClientRect()
      card.style.setProperty('--mx', `${event.clientX - rect.left}px`)
      card.style.setProperty('--my', `${event.clientY - rect.top}px`)
    })
  },
  { passive: true },
)

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
