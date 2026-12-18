import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Routes, Route } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Video } from 'lucide-react'
import { Catalog, Product } from './Shop'
import './style.css'

const queries = new QueryClient({ defaultOptions: { queries: { retry: 1 } } })

function App() {
  return <BrowserRouter>
    <header><nav className="wrap flex items-center gap-5">
      <Link to="/" className="brand"><Video size={25} />CartCall</Link>
      <Link to="/">Shop</Link>
    </nav></header>
    <main className="wrap">
      <Routes>
        <Route path="/" element={<Catalog />} />
        <Route path="/products/:slug" element={<Product />} />
        <Route path="*" element={<Link to="/">Page unavailable · Return to shop</Link>} />
      </Routes>
    </main>
  </BrowserRouter>
}

createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={queries}><App /></QueryClientProvider>
)
