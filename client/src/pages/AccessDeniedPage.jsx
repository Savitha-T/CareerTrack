import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';

export default function AccessDeniedPage() {
  const { user, logout } = useAuth();
  const workspace = user?.role === 'admin' ? 'admin' : 'student';

  return (
    <main className="route-status">
      <section className="route-status-card">
        <span className="auth-icon" aria-hidden="true">!</span>
        <p className="section-kicker">ROLE-RESTRICTED AREA</p>
        <h1>That workspace isn’t available to this account.</h1>
        <p>
          You’re signed in as {user?.role === 'admin' ? 'an administrator' : 'a student'}.
          Use the matching workspace or sign out to switch accounts.
        </p>
        <div className="denied-actions">
          <Link className="auth-submit link-button" to={`/${workspace}`}>
            Continue to your workspace
          </Link>
          <button className="text-button" type="button" onClick={logout}>
            Sign out
          </button>
        </div>
      </section>
    </main>
  );
}
