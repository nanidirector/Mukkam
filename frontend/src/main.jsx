import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />

    <footer className="mukkam-credit">
      Designed by <strong>Nikhilesh Ande</strong>
    </footer>
  </StrictMode>,
)