import axios from 'axios';

export const AUTH_TOKEN_KEY = 'careertrack.accessToken';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = window.sessionStorage.getItem(AUTH_TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      error.response?.status === 401 &&
      (
        error.config?.headers?.Authorization ||
        error.config?.headers?.authorization ||
        error.config?.headers?.get?.('Authorization')
      )
    ) {
      window.dispatchEvent(new Event('careertrack:unauthorized'));
    }

    const responseData = error.response?.data;
    const message = typeof responseData?.message === 'string'
      ? responseData.message
      : error.response
        ? 'The request could not be completed.'
        : 'Unable to reach CareerTrack. Check your connection and try again.';
    const normalizedError = new Error(message);
    normalizedError.name = 'ApiError';
    normalizedError.status = error.response?.status;
    normalizedError.errors = Array.isArray(responseData?.errors)
      ? responseData.errors
        .filter((item) => (
          item &&
          typeof item.field === 'string' &&
          typeof item.message === 'string'
        ))
        .map(({ field, message: fieldMessage }) => ({
          field,
          message: fieldMessage,
        }))
      : [];
    return Promise.reject(normalizedError);
  },
);

export default api;
