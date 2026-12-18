import React from 'react'
import { createRoot } from 'react-dom/client'

function App() {
  const [status, setStatus] = React.useState('Connecting…')
  React.useEffect(() => {
    fetch('/health').then(response => setStatus(response.ok ? 'Connected' : 'Unavailable'))
      .catch(() => setStatus('Offline'))
  }, [])
  return <main><h1>CartCall</h1><p role="status">Store API · {status}</p></main>
}

createRoot(document.getElementById('root')).render(<App />)
