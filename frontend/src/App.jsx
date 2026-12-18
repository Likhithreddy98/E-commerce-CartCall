import { useAuth } from '@clerk/react'
import { Route, Routes, Navigate } from 'react-router'
import PageLoader from './components/PageLoader'
import Layout from './components/Layout'
import HomePage from './pages/HomePage'
import ProductDetailPage from './pages/ProductDetailPage'
import CartPage from './pages/CartPage'

export default function App() {
  const { isLoaded, isSignedIn } = useAuth()
  if (!isLoaded) return <PageLoader />
  return <Layout>
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/product/:slug" element={<ProductDetailPage />} />
      <Route path="/cart" element={<CartPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </Layout>
}
