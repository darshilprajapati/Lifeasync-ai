import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { triggerBackendWarmup } from './utils/keepAlive'

// Trigger non-blocking backend warm-up immediately on app boot, independent of React rendering/routing
triggerBackendWarmup();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
