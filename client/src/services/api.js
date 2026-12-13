import axios from 'axios';

export const AUTH_TOKEN_KEY = 'careertrack.accessToken';

function isPublicAuthRequest(url = '') {
  const path = url.split('?')[0].replace(/\/+$/, '');
  return ['/auth/login', '/auth/admin/login', '/auth/register']
    .some((endpoint) => path === endpoint || path.endsWith(endpoint));
}

function getBearerToken(headers) {
  const authorization = headers?.get?.('Authorization')
    || headers?.Authorization
    || headers?.authorization;
  const match = typeof authorization === 'string'
    ? /^Bearer\s+([^\s]+)$/i.exec(authorization)
    : null;
  return match?.[1] || '';
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = window.sessionStorage.getItem(AUTH_TOKEN_KEY);
  if (token && !isPublicAuthRequest(config.url)) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    if (typeof config.headers.delete === 'function') {
      config.headers.delete('Content-Type');
    } else {
      delete config.headers['Content-Type'];
      delete config.headers['content-type'];
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const requestToken = getBearerToken(error.config?.headers);
    if (
      error.response?.status === 401 &&
      requestToken &&
      window.sessionStorage.getItem(AUTH_TOKEN_KEY) === requestToken
    ) {
      window.dispatchEvent(new Event('careertrack:unauthorized'));
    }

    let responseData = error.response?.data;
    if (typeof Blob !== 'undefined' && responseData instanceof Blob) {
      const contentType = error.response?.headers?.['content-type'] || responseData.type;
      if (contentType.includes('application/json')) {
        responseData = JSON.parse(await responseData.text());
      }
    }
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
