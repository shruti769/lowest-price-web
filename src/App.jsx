import TestPaymentMonitor from './components/TestPaymentMonitor';
import RemovedLoginWatcher from './components/RemovedLoginWatcher';
import { lazy } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ShopProvider } from './store/ShopContext';
import Layout from './components/Layout';
import Home from './pages/Home';
import { AllCategories, CategoryPage, CampaignPage, CollectionPage, SearchPage } from './pages/Browse';
import Product from './pages/Product';
import Cart from './pages/Cart';
import Login from './pages/Login';

// Pages a shopper doesn't need on first visit load on demand (keeps the first download small).
// Shopping pages (home, browse, product, cart) stay in the main bundle so they open instantly.
const named = (load, name) => lazy(() => load().then((m) => ({ default: m[name] })));
const loadOrders = () => import('./pages/Orders');
const loadAccount = () => import('./pages/Account');
const Checkout = lazy(() => import('./pages/Checkout'));
const OrdersPage = named(loadOrders, 'OrdersPage');
const OrderDetail = named(loadOrders, 'OrderDetail');
const PickupOrderDetail = named(loadOrders, 'PickupOrderDetail');
const WholesaleOrderDetail = named(loadOrders, 'WholesaleOrderDetail');
const AccountPage = named(loadAccount, 'AccountPage');
const NotFound = named(loadAccount, 'NotFound');
const OffersPage = named(loadAccount, 'OffersPage');
const WishlistPage = named(loadAccount, 'WishlistPage');
const TermsPage = lazy(() => import('./pages/Terms'));
const DeleteAccount = lazy(() => import('./pages/DeleteAccount'));
const PrivacyPage = lazy(() => import('./pages/Privacy'));
const AuthCallback = lazy(() => import('./pages/AuthCallback'));
const HelpPage = lazy(() => import('./pages/Help'));
const WholesalePage = lazy(() => import('./pages/Wholesale'));

// Login opens as a popup over the page the shopper was on (passed as `state.background`).
// Opened directly (e.g. /login?next=/checkout), it shows over the home page.
function AppRoutes() {
  const location = useLocation();
  const background = location.state?.background;
  return (
    <>
      <Routes location={background || location}>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="categories" element={<AllCategories />} />
          <Route path="category/:id" element={<CategoryPage />} />
          <Route path="campaign/:id" element={<CampaignPage />} />
          <Route path="collection/:id" element={<CollectionPage />} />
          <Route path="search" element={<SearchPage />} />
          <Route path="product/:id" element={<Product />} />
          <Route path="cart" element={<Cart />} />
          <Route path="checkout" element={<Checkout />} />
          <Route path="login" element={<Home />} />
          <Route path="auth/callback" element={<AuthCallback />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="orders/:id" element={<OrderDetail />} />
          <Route path="orders/wholesale/:id" element={<WholesaleOrderDetail />} />
          <Route path="orders/pickup/:id" element={<PickupOrderDetail />} />
          <Route path="account" element={<AccountPage />} />
          <Route path="wishlist" element={<WishlistPage />} />
          <Route path="offers" element={<OffersPage />} />
          <Route path="terms" element={<TermsPage />} />
          <Route path="delete-account" element={<DeleteAccount />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="help" element={<HelpPage />} />
          <Route path="wholesale" element={<WholesalePage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
      <Routes>
        <Route path="login" element={<Login />} />
        <Route path="*" element={null} />
      </Routes>
    </>
  );
}

export default function App() {
  return (
    <ShopProvider>
      <BrowserRouter>
        <TestPaymentMonitor />
        <RemovedLoginWatcher />
        <AppRoutes />
      </BrowserRouter>
    </ShopProvider>
  );
}
