import type { ReactNode } from 'react';
import { BrowserRouter, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Button } from './components/Button';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './hooks/useAuth';
import { AdminPage } from './pages/AdminPage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { BookingsPage } from './pages/BookingsPage';
import { EventsPage } from './pages/EventsPage';

export function Guard({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (admin && user.role !== 'ADMIN') return <Navigate to="/events" replace />;
  return <>{children}</>;
}

function Shell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <NavLink to="/events" className="text-lg font-black tracking-tight text-brand">
            TICKETLY
          </NavLink>
          <nav className="flex items-center gap-2 sm:gap-5">
            {user && (
              <>
                <NavLink to="/events" className="text-sm font-medium text-muted hover:text-ink">
                  Events
                </NavLink>
                <NavLink to="/bookings" className="text-sm font-medium text-muted hover:text-ink">
                  My bookings
                </NavLink>
                {user.role === 'ADMIN' && (
                  <NavLink to="/admin" className="text-sm font-medium text-muted hover:text-ink">
                    Admin
                  </NavLink>
                )}
                <span className="hidden text-sm text-muted md:inline">
                  Hi, {user.name.split(' ')[0]}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    logout();
                    navigate('/login');
                  }}
                >
                  Sign out
                </Button>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
        <Routes>
          <Route
            path="/events"
            element={
              <Guard>
                <EventsPage />
              </Guard>
            }
          />
          <Route
            path="/bookings"
            element={
              <Guard>
                <BookingsPage />
              </Guard>
            }
          />
          <Route
            path="/admin"
            element={
              <Guard admin>
                <AdminPage />
              </Guard>
            }
          />
          <Route path="*" element={<Navigate to="/events" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/*" element={<Shell />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
