import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/archivo/wght-italic.css'
import './style.css'
import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Cart, Home, Layout, NotFound, ProductPage, ShopProvider } from './Shop'
const Admin = lazy(() => import('./Admin'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/admin" element={<Suspense fallback={<p className="wrap state">Loading…</p>}><Admin /></Suspense>} />
        <Route element={<ShopProvider><Layout /></ShopProvider>}>
          <Route path="/" element={<Home />} />
          <Route path="/p/:slug" element={<ProductPage />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
