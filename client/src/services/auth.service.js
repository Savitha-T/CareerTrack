import api from './api.js';

function getResponseData(response) {
  const data = response.data?.data;
  if (!data || typeof data !== 'object') {
    throw new Error('The server returned an unexpected authentication response.');
  }
  return data;
}

export async function registerStudent(credentials) {
  const response = await api.post('/auth/register', credentials);
  return getResponseData(response);
}

export async function loginStudent(credentials) {
  const response = await api.post('/auth/login', credentials);
  return getResponseData(response);
}

export async function loginAdmin(credentials) {
  const response = await api.post('/auth/admin/login', credentials);
  return getResponseData(response);
}

export async function getCurrentUser() {
  const response = await api.get('/auth/me');
  return getResponseData(response);
}
