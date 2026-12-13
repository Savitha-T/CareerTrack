import { useLocation, useNavigate } from 'react-router-dom';
import AuthPage from './AuthPage.jsx';
import { useAuth } from '../hooks/useAuth.js';

export default function StudentLoginPage() {
  const { loginAsStudent } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  async function handleLogin(credentials) {
    await loginAsStudent(credentials);
    navigate(location.state?.from?.pathname || '/student', { replace: true });
  }

  return <AuthPage page="studentLogin" onSubmit={handleLogin} />;
}
