import { useAuth } from '@clerk/react'
import { Route, Routes, Navigate } from 'react-router'
import PageLoader from './components/PageLoader'
import Layout from './components/Layout'
import AdminProductsPage from './pages/AdminProductsPage'
import CheckoutReturnPage from './pages/CheckoutReturnPage'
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
      <Route path="/admin" element={isSignedIn ? <AdminProductsPage /> : <Navigate to="/" replace />} />
      <Route path="/checkout/return" element={isSignedIn ? <CheckoutReturnPage /> : <Navigate to="/" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </Layout>
}
