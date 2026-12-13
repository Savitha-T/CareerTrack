import { useLocation, useNavigate } from 'react-router-dom';
import AuthPage from './AuthPage.jsx';
import { useAuth } from '../hooks/useAuth.js';

export default function AdminLoginPage() {
  const { loginAsAdmin } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  async function handleLogin(credentials) {
    await loginAsAdmin(credentials);
    navigate(location.state?.from?.pathname || '/admin', { replace: true });
  }

  return <AuthPage page="adminLogin" onSubmit={handleLogin} />;
}
