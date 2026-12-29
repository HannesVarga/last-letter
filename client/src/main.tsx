import '@fontsource-variable/anybody/standard.css'
import './styles.css'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { ErrorScreen } from './ui/ErrorScreen.tsx'

createRoot(document.getElementById('root')!).render(<ErrorScreen><App /></ErrorScreen>)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}) })
}
