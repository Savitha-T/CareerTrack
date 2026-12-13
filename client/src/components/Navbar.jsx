import { LogOut, Menu } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import Button from './ui/Button.jsx';

export default function Navbar({
  role,
  onMenuToggle,
  isMenuOpen = false,
  pageTitle = 'Workspace',
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/', { replace: true });
  }

  return (
    <header className="app-navbar">
      <div className="navbar-leading">
        <Button
          className="navbar-menu-button"
          variant="ghost"
          size="icon"
          aria-label="Open navigation menu"
          aria-expanded={isMenuOpen}
          aria-controls="careertrack-sidebar"
          onClick={onMenuToggle}
        >
          <Menu size={20} aria-hidden="true" />
        </Button>
        <div className="navbar-page-context">
          <span className="navbar-overline">
            {role === 'admin' ? 'PLACEMENT MANAGEMENT' : 'CAREER DEVELOPMENT'}
          </span>
          <span className="navbar-page-title">{pageTitle}</span>
        </div>
      </div>

      <div className="navbar-actions">
        <div className="navbar-user">
          <span className={`navbar-avatar${role === 'admin' ? ' admin-avatar' : ''}`}>
            {user?.name?.trim()?.[0]?.toUpperCase() || 'U'}
          </span>
          <span className="navbar-user-copy">
            <strong>{user?.name || 'CareerTrack user'}</strong>
            <small>{role === 'admin' ? 'Administrator' : 'Student'}</small>
          </span>
        </div>
        <Button
          className="navbar-logout"
          variant="outline"
          size="small"
          onClick={handleLogout}
        >
          <LogOut size={15} aria-hidden="true" />
          <span>Sign out</span>
        </Button>
      </div>
    </header>
  );
}
