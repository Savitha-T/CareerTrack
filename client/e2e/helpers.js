import { expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

export const API_URL = process.env.PLAYWRIGHT_API_URL || 'http://localhost:5000/api';
export const TOKEN_KEY = 'careertrack.accessToken';

export const adminCreds = {
  email: process.env.PLAYWRIGHT_ADMIN_EMAIL || '',
  password: process.env.PLAYWRIGHT_ADMIN_PASSWORD || '',
};

export function uniqueTestStudent() {
  const stamp = `${Date.now()}-${randomUUID().slice(0, 8)}`;
  return {
    name: `E2E Student ${stamp}`,
    email: `e2e-student-${stamp}@example.invalid`,
    password: 'E2eStudent!Pass2026',
  };
}

export function futureDateTimeLocal(daysFromNow = 30) {
  const d = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export async function loginViaUi(page, { email, password, submitLabel }) {
  await page.goto('/student/login');
  await page.getByLabel('Email address').fill(email);
  // exact:true — the "Show password" toggle button also matches a loose label lookup.
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: submitLabel }).click();
}

export async function adminLoginViaUi(page, { email, password }) {
  await page.goto('/admin/login');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in as an admin' }).click();
}

/**
 * Registers a brand-new test student through the public API and returns
 * { credentials, token }. Test data only: a throwaway account, never a
 * pre-existing user, and nothing is deleted or reset afterwards.
 */
export async function registerTestStudent(request) {
  const student = uniqueTestStudent();
  const res = await request.post(`${API_URL}/auth/register`, { data: student });
  expect(res.ok(), `student registration failed: ${res.status()} ${await res.text()}`).toBeTruthy();
  const body = await res.json();
  return { credentials: student, token: body.data.token };
}

/**
 * Logs into the existing admin account through the API (credentials are
 * injected by playwright.config.js from server/.env). Returns the JWT.
 * The admin account must already exist — tests never provision accounts
 * in the application database by other means.
 */
export async function adminTokenViaApi(request) {
  const res = await request.post(`${API_URL}/auth/admin/login`, {
    data: { email: adminCreds.email, password: adminCreds.password },
  });
  expect(res.ok(), `admin login failed: ${res.status()} ${await res.text()}`).toBeTruthy();
  const body = await res.json();
  return body.data.token;
}

/** Injects a JWT into sessionStorage and reloads so AuthContext picks it up. */
export async function setSessionToken(page, token) {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.evaluate(
    ([key, value]) => window.sessionStorage.setItem(key, value),
    [TOKEN_KEY, token]
  );
}
