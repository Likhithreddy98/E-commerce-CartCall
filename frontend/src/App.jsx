import { useAuth } from "./lib/session";
import { Route, Routes, Navigate } from "react-router";
import PageLoader from "./components/PageLoader";
import Layout from "./components/Layout";
import AdminProductsPage from "./pages/AdminProductsPage";
import CheckoutReturnPage from "./pages/CheckoutReturnPage";
import OrdersPage from "./pages/OrdersPage";
import OrderDetailPage from "./pages/OrderDetailPage";
import OrderSummaryPage from "./pages/OrderSummaryPage";
import { lazy, Suspense } from "react";
const OrderVideoPage = lazy(() => import("./pages/OrderVideoPage"));
const OrderChatPage = lazy(() => import("./pages/OrderChatPage"));
import { SentryDemoPage } from "./pages/SentryDemoPage";
import HomePage from "./pages/HomePage";
import ProductDetailPage from "./pages/ProductDetailPage";
import CartPage from "./pages/CartPage";

export default function App() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <PageLoader />;
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/product/:slug" element={<ProductDetailPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route
          path="/admin"
          element={isSignedIn ? <AdminProductsPage /> : <Navigate to="/" replace />}
        />
        <Route
          path="/checkout/return"
          element={isSignedIn ? <CheckoutReturnPage /> : <Navigate to="/" replace />}
        />
        <Route path="/orders" element={isSignedIn ? <OrdersPage /> : <Navigate to="/" replace />} />
        <Route
          path="/orders/:id"
          element={isSignedIn ? <OrderDetailPage /> : <Navigate to="/" replace />}
        >
          <Route
            path="chat"
            element={
              <Suspense fallback={<PageLoader />}>
                <OrderChatPage />
              </Suspense>
            }
          />
          <Route index element={<OrderSummaryPage />} />
        </Route>
        <Route
          path="/orders/:id/call"
          element={
            isSignedIn ? (
              <Suspense fallback={<PageLoader />}>
                <OrderVideoPage />
              </Suspense>
            ) : (
              <Navigate to="/" replace />
            )
          }
        />
        {import.meta.env.DEV && <Route path="/demo-sentry" element={<SentryDemoPage />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
