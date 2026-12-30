import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { Workspace } from './workspace/Workspace'
import './styles.css'
import './motion.css'
import './walkthrough.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {location.pathname.replace(/\/$/, '') === '/workspace' ? <Workspace /> : <App />}
  </React.StrictMode>,
)
