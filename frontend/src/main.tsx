import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './text/fonts.css'
import './index.css'
import App from './App.tsx'
import RepairGate from './RepairGate.tsx'

// After an update the files get new names. A page that was open before asks for old ones, so load it again, once.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('karunaadu-reloaded') ?? 0)
  if (Date.now() - last < 60_000) return
  event.preventDefault()
  sessionStorage.setItem('karunaadu-reloaded', String(Date.now()))
  location.reload()
})

// The code did arrive, only late.
document.querySelector('.repair')?.remove()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RepairGate>
      <App />
    </RepairGate>
  </StrictMode>,
)
