import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Link, Routes, Route } from 'react-router'
import HomePage from './pages/HomePage'
import ProductDetailPage from './pages/ProductDetailPage'
import CartPage from './pages/CartPage'
import { useCart } from './store/cart'
import './index.css'

const client = new QueryClient()
function App() {
  const count = useCart(s => s.items.reduce((n, item) => n + item.quantity, 0))
  return <main className="mx-auto max-w-7xl p-6">
    <nav className="flex justify-between mb-6">
      <Link to="/">CartCall</Link><Link to="/cart">Cart ({count})</Link>
    </nav>
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/product/:slug" element={<ProductDetailPage />} />
      <Route path="/cart" element={<CartPage />} />
    </Routes>
  </main>
}
createRoot(document.getElementById('root')).render(
  <QueryClientProvider client={client}><BrowserRouter><App /></BrowserRouter></QueryClientProvider>
)
