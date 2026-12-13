import { useNavigate } from 'react-router-dom';
import AuthPage from './AuthPage.jsx';
import { useAuth } from '../hooks/useAuth.js';

export default function StudentRegistrationPage() {
  const { registerAsStudent } = useAuth();
  const navigate = useNavigate();

  async function handleRegistration(credentials) {
    await registerAsStudent(credentials);
    navigate('/student', { replace: true });
  }

  return <AuthPage page="studentRegistration" onSubmit={handleRegistration} />;
}
