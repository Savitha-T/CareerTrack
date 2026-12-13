import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';

function RouteStatus({ title, message }) {
  return (
    <main className="route-status">
      <div className="route-status-card" role="status">
        <span className="brand-mark" aria-hidden="true">C</span>
        <h1>{title}</h1>
        <p>{message}</p>
      </div>
    </main>
  );
}

function homeForRole(role) {
  return role === 'admin' ? '/admin' : '/student';
}

export default function ProtectedRoute({
  allowedRoles,
  guestOnly = false,
  loginPath = '/student/login',
}) {
  const { user, isLoading, sessionError } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <RouteStatus
        title="Checking your session"
        message="Please wait while CareerTrack verifies your sign-in."
      />
    );
  }

  if (guestOnly && user) {
    return <Navigate to={homeForRole(user.role)} replace />;
  }

  if (!guestOnly && !user) {
    return (
      <Navigate
        to={loginPath}
        replace
        state={{ from: location }}
      />
    );
  }

  if (
    !guestOnly &&
    allowedRoles &&
    !allowedRoles.includes(user.role)
  ) {
    return <Navigate to="/access-denied" replace />;
  }

  if (!guestOnly && sessionError) {
    return (
      <RouteStatus
        title="Unable to verify your session"
        message={sessionError}
      />
    );
  }

  return <Outlet />;
}
