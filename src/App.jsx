import React, { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import AppShell from './components/Layout/AppShell.jsx';
import { useAuth } from './context/AuthContext.jsx';
import { useToast } from './context/ToastContext.jsx';
import AdminSettingsPage from './pages/AdminSettingsPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import SchedulesPage from './pages/SchedulesPage.jsx';
import StationsPage from './pages/StationsPage.jsx';
import StudentsPage from './pages/StudentsPage.jsx';
import TicketsPage from './pages/TicketsPage.jsx';
import UsagePage from './pages/UsagePage.jsx';

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--text-secondary)] text-sm font-medium">
        Verifying institutional session…
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}

// TC-03: Route-level RBAC guard — redirects unauthorized roles to /dashboard with access-denied alert
function RequireRole({ allowedRoles, deniedMessage, children }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAllowed = Boolean(user && allowedRoles.includes(user.role));

  useEffect(() => {
    if (user && !isAllowed) {
      toast('danger', 'Access Denied', deniedMessage);
    }
  }, [user, isAllowed, deniedMessage, toast]);

  if (!isAllowed) {
    return (
      <Navigate
        to="/dashboard"
        replace
        state={{ accessDeniedMessage: deniedMessage }}
      />
    );
  }

  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/stations" element={<StationsPage />} />
        <Route path="/tickets" element={<TicketsPage />} />
        <Route path="/usage" element={<UsagePage />} />

        <Route
          path="/students"
          element={
            <RequireRole
              allowedRoles={['admin', 'programHead', 'teacher']}
              deniedMessage="Only faculty members and IT Administrators can view the checked-in students roster."
            >
              <StudentsPage />
            </RequireRole>
          }
        />

        <Route path="/schedules" element={<SchedulesPage />} />

        <Route
          path="/schedules/manage"
          element={
            <RequireRole
              allowedRoles={['programHead']}
              deniedMessage="Schedule management (/schedules/manage) is restricted exclusively to Academic Program Heads."
            >
              <SchedulesPage />
            </RequireRole>
          }
        />

        <Route
          path="/admin/settings"
          element={
            <RequireRole
              allowedRoles={['admin']}
              deniedMessage="System Settings (/admin/settings) is restricted exclusively to IT Administrators."
            >
              <AdminSettingsPage />
            </RequireRole>
          }
        />
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
