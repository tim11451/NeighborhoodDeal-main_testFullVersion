import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { MessagesProvider } from './context/MessagesContext';
import Navbar from './components/common/Navbar';
import ProtectedRoute from './routes/ProtectedRoute';
import HomePage from './pages/consumer/HomePage';
import GroupDetailPage from './pages/consumer/GroupDetailPage';
import CartPage from './pages/consumer/CartPage';
import CheckoutPage from './pages/consumer/CheckoutPage';
import OrdersPage from './pages/consumer/OrdersPage';
import OrderDetailPage from './pages/consumer/OrderDetailPage';
import ItemDetailPage from './pages/consumer/ItemDetailPage';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import ProfilePage from './pages/ProfilePage';
import OrganizerGroupsPage from './pages/organizer/OrganizerGroupsPage';
import OrganizerGroupEditPage from './pages/organizer/OrganizerGroupEditPage';
import OrganizerOrdersPage from './pages/organizer/OrganizerOrdersPage';
import OrganizerOrderDetailPage from './pages/organizer/OrganizerOrderDetailPage';
import MessagesPage from './pages/MessagesPage';

function HomeRoute() {
  const { user } = useAuth();
  if (user?.role === 'organizer') {
    return <Navigate to="/organizer/orders" replace />;
  }
  return <HomePage />;
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <MessagesProvider>
          <Navbar />
          <Routes>
            <Route path="/" element={<HomeRoute />} />
            <Route path="/groups/:id" element={<GroupDetailPage />} />
            <Route path="/items/:id" element={<ItemDetailPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/cart"
              element={
                <ProtectedRoute role="consumer">
                  <CartPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/checkout"
              element={
                <ProtectedRoute role="consumer">
                  <CheckoutPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/orders"
              element={
                <ProtectedRoute role="consumer">
                  <OrdersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/orders/:id"
              element={
                <ProtectedRoute role="consumer">
                  <OrderDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/groups"
              element={
                <ProtectedRoute role="organizer">
                  <OrganizerGroupsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/groups/new"
              element={
                <ProtectedRoute role="organizer">
                  <OrganizerGroupEditPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/groups/:id"
              element={
                <ProtectedRoute role="organizer">
                  <OrganizerGroupEditPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/orders"
              element={
                <ProtectedRoute role="organizer">
                  <OrganizerOrdersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/organizer/orders/:id"
              element={
                <ProtectedRoute role="organizer">
                  <OrganizerOrderDetailPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/messages"
              element={
                <ProtectedRoute>
                  <MessagesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/messages/:peerId"
              element={
                <ProtectedRoute>
                  <MessagesPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<p className="content muted">Page not found</p>} />
          </Routes>
        </MessagesProvider>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;