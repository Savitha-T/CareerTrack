import { ArrowLeft, GraduationCap, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import AuthForm from '../components/AuthForm.jsx';
import { useAuth } from '../hooks/useAuth.js';

const PAGE_CONFIG = {
  studentLogin: {
    eyebrow: 'STUDENT ACCESS',
    mode: 'studentLogin',
    icon: GraduationCap,
    backLabel: 'Back to CareerTrack',
    backPath: '/',
  },
  studentRegistration: {
    eyebrow: 'YOUR CAREER STARTS HERE',
    mode: 'studentRegistration',
    icon: GraduationCap,
    backLabel: 'Back to CareerTrack',
    backPath: '/',
  },
  adminLogin: {
    eyebrow: 'PLACEMENT TEAM ACCESS',
    mode: 'adminLogin',
    icon: ShieldCheck,
    backLabel: 'Back to CareerTrack',
    backPath: '/',
  },
};

export default function AuthPage({
  page,
  onSubmit,
}) {
  const { sessionError } = useAuth();
  const config = PAGE_CONFIG[page];
  const PageIcon = config.icon;

  return (
    <main className="auth-shell">
      <header className="auth-topbar">
        <Link className="brand" to="/" aria-label="CareerTrack home">
          <span className="brand-mark">
            <GraduationCap size={23} strokeWidth={2.2} />
          </span>
          <span className="brand-name">CareerTrack</span>
        </Link>
        <span className="auth-topbar-note">STUDENT CAREER &amp; PLACEMENT HUB</span>
      </header>

      <section className="auth-content" aria-labelledby="auth-heading">
        <Link className="auth-back" to={config.backPath}>
          <ArrowLeft size={16} aria-hidden="true" />
          {config.backLabel}
        </Link>

        <div className="auth-card">
          <div className="auth-card-heading">
            <span className="auth-icon">
              <PageIcon size={21} aria-hidden="true" />
            </span>
            <span className="section-kicker">{config.eyebrow}</span>
            <h1 id="auth-heading">
              {page === 'studentLogin' && 'Welcome back'}
              {page === 'studentRegistration' && 'Create your account'}
              {page === 'adminLogin' && 'Welcome back'}
            </h1>
            <p>
              {page === 'studentLogin' && 'Sign in to continue your career journey.'}
              {page === 'studentRegistration' && 'Create a student account to get started.'}
              {page === 'adminLogin' && 'Sign in to manage placement activity.'}
            </p>
          </div>

          {sessionError && (
            <div className="form-alert session-alert" role="status">
              {sessionError}
            </div>
          )}
          <AuthForm
            mode={config.mode}
            onSubmit={onSubmit}
            footer={(
              <div className="auth-form-footer">
                {page === 'studentLogin' && (
                  <p>
                    New to CareerTrack? <Link to="/student/register">Create an account</Link>
                  </p>
                )}
                {page === 'studentRegistration' && (
                  <p>
                    Already registered? <Link to="/student/login">Sign in</Link>
                  </p>
                )}
                {page === 'adminLogin' && (
                  <p>Administrator accounts are provisioned by your organization.</p>
                )}
              </div>
            )}
          />
        </div>

        <p className="auth-privacy-note">
          Your account is protected with secure, role-based access.
        </p>
      </section>
    </main>
  );
}
