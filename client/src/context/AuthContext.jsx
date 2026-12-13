import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  getCurrentUser,
  loginAdmin,
  loginStudent,
  registerStudent,
} from '../services/auth.service.js';
import { AUTH_TOKEN_KEY } from '../services/api.js';

const AuthContext = createContext(null);

function isPublicUser(user) {
  return Boolean(
    user &&
    typeof user.id === 'string' &&
    typeof user.name === 'string' &&
    typeof user.email === 'string' &&
    ['student', 'admin'].includes(user.role),
  );
}

function saveAuthentication(payload, expectedRole) {
  if (
    typeof payload?.token !== 'string' ||
    !payload.token ||
    !isPublicUser(payload.user) ||
    payload.user.role !== expectedRole
  ) {
    throw new Error('The account could not be authenticated with this sign-in option.');
  }

  window.sessionStorage.setItem(AUTH_TOKEN_KEY, payload.token);
  return payload.user;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');

  useEffect(() => {
    function handleUnauthorized() {
      window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
      setUser(null);
      setSessionError('Your session has expired. Please sign in again.');
    }

    window.addEventListener('careertrack:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('careertrack:unauthorized', handleUnauthorized);
  }, []);

  useEffect(() => {
    let active = true;
    const token = window.sessionStorage.getItem(AUTH_TOKEN_KEY);

    if (!token) {
      setIsLoading(false);
      return () => {
        active = false;
      };
    }

    getCurrentUser()
      .then(({ user: currentUser }) => {
        if (
          !active ||
          window.sessionStorage.getItem(AUTH_TOKEN_KEY) !== token
        ) {
          return;
        }
        if (!isPublicUser(currentUser)) {
          window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
          setUser(null);
          setSessionError('Your session could not be verified. Please sign in again.');
          return;
        }
        setUser(currentUser);
      })
      .catch((error) => {
        if (
          !active ||
          window.sessionStorage.getItem(AUTH_TOKEN_KEY) !== token
        ) {
          return;
        }
        if (error.status === 401) {
          window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
          setUser(null);
          setSessionError('Your session has expired. Please sign in again.');
          return;
        }
        setSessionError(error.message);
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const authenticate = useCallback(async (operation, credentials, role) => {
    setSessionError('');
    const payload = await operation(credentials);
    const authenticatedUser = saveAuthentication(payload, role);
    setUser(authenticatedUser);
    return authenticatedUser;
  }, []);

  const loginAsStudent = useCallback(
    (credentials) => authenticate(loginStudent, credentials, 'student'),
    [authenticate],
  );
  const loginAsAdmin = useCallback(
    (credentials) => authenticate(loginAdmin, credentials, 'admin'),
    [authenticate],
  );
  const registerAsStudent = useCallback(
    (credentials) => authenticate(registerStudent, credentials, 'student'),
    [authenticate],
  );

  const logout = useCallback(() => {
    window.sessionStorage.removeItem(AUTH_TOKEN_KEY);
    setUser(null);
    setSessionError('');
  }, []);

  const value = useMemo(() => ({
    user,
    isLoading,
    sessionError,
    loginAsStudent,
    loginAsAdmin,
    registerAsStudent,
    logout,
  }), [
    user,
    isLoading,
    sessionError,
    loginAsStudent,
    loginAsAdmin,
    registerAsStudent,
    logout,
  ]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export default AuthContext;
