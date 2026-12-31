import React from 'react'
import ReactDOM from 'react-dom/client'
import Appearance from './ui/Appearance'
import App from './App'
import './styles/global.css'
import './styles/admin.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Appearance>
      <App />
    </Appearance>
  </React.StrictMode>
)
