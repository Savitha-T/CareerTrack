import { defineConfig, devices } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const clientDir = dirname(fileURLToPath(import.meta.url)); // client/
const serverDir = resolve(clientDir, '../server');

function readServerEnv() {
  const envPath = resolve(serverDir, '.env');
  const values = {};
  if (!existsSync(envPath)) return values;
  for (const rawLine of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    values[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return values;
}

const serverEnv = readServerEnv();
const ADMIN_EMAIL = process.env.PLAYWRIGHT_ADMIN_EMAIL || serverEnv.ADMIN_EMAIL || '';
const ADMIN_PASSWORD = process.env.PLAYWRIGHT_ADMIN_PASSWORD || serverEnv.ADMIN_PASSWORD || '';
const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:5173';

if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  throw new Error(
    'Playwright admin credentials are missing. Set PLAYWRIGHT_ADMIN_EMAIL / PLAYWRIGHT_ADMIN_PASSWORD, ' +
      'or ADMIN_EMAIL / ADMIN_PASSWORD in server/.env (the account must already exist; ' +
      'provision it once with: cd server && npm run create-admin).'
  );
}

process.env.PLAYWRIGHT_ADMIN_EMAIL = ADMIN_EMAIL;
process.env.PLAYWRIGHT_ADMIN_PASSWORD = ADMIN_PASSWORD;

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.spec.js',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: BASE_URL,
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  // Reuse already-running servers when present (the normal case here:
  // CareerTrack backend on :5000 and Vite dev server on :5173).
  // webServer only starts a process when the port is free, so no duplicate
  // backend is ever spawned while the existing one is up.
  webServer: [
    {
      command: 'npm run dev',
      cwd: serverDir,
      url: 'http://localhost:5000/api/health',
      reuseExistingServer: true,
      timeout: 120_000,
    },
    {
      command: 'npm run dev',
      cwd: clientDir,
      url: 'http://localhost:5173',
      reuseExistingServer: true,
      timeout: 120_000,
    },
  ],
});
