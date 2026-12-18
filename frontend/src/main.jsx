import * as Sentry from '@sentry/react'
import { SentryErrorFallback } from './components/SentryErrorFallback'
import { SentryUserSync } from './components/SentryUserSync'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router'
import { ClerkProvider, useAuth } from '@clerk/react'
import { useMemo } from 'react'
import App from './App'
import './index.css'

if (import.meta.env.VITE_SENTRY_DSN) {
  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    environment: import.meta.env.MODE,
    integrations: [Sentry.browserTracingIntegration(), Sentry.replayIntegration({
      maskAllText: true, maskAllInputs: true, blockAllMedia: true
    })],
    tracesSampleRate: 0.1,
    replaysOnErrorSampleRate: 0.1,
    enableLogs: true
  })
}

function Session() {
  const { userId } = useAuth()
  const client = useMemo(() => new QueryClient(), [userId])
  return <QueryClientProvider client={client}>
    <BrowserRouter>
      <SentryUserSync />
      <Sentry.ErrorBoundary fallback={<SentryErrorFallback />}>
        <App key={userId} />
      </Sentry.ErrorBoundary>
    </BrowserRouter>
  </QueryClientProvider>
}

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY
createRoot(document.getElementById('root')).render(
  publishableKey ? <ClerkProvider publishableKey={publishableKey}><Session /></ClerkProvider>
    : <p className="p-8">Set VITE_CLERK_PUBLISHABLE_KEY in frontend/.env to open CartCall.</p>
)
