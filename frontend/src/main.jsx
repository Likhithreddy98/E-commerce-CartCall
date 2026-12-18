import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router'
import { ClerkProvider, useAuth } from '@clerk/react'
import { useMemo } from 'react'
import App from './App'
import './index.css'

function Session() {
  const { userId } = useAuth()
  const client = useMemo(() => new QueryClient(), [userId])
  return <QueryClientProvider client={client}>
    <BrowserRouter><App key={userId} /></BrowserRouter>
  </QueryClientProvider>
}

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY
createRoot(document.getElementById('root')).render(
  publishableKey ? <ClerkProvider publishableKey={publishableKey}><Session /></ClerkProvider>
    : <p className="p-8">Set VITE_CLERK_PUBLISHABLE_KEY in frontend/.env to open CartCall.</p>
)
