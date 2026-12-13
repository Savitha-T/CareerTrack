import { expect, test } from '@playwright/test';
import { adminTokenViaApi, registerTestStudent, setSessionToken } from './helpers.js';

test.describe('Protected routes and unauthorized access', () => {
  test('anonymous visitor is redirected from student dashboard to student login', async ({ page }) => {
    await page.goto('/student/dashboard');
    await expect(page).toHaveURL(/\/student\/login$/);
    await expect(page.getByRole('button', { name: 'Sign in as a student' })).toBeVisible();
  });

  test('anonymous visitor is redirected from admin dashboard to admin login', async ({ page }) => {
    await page.goto('/admin/dashboard');
    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(page.getByRole('button', { name: 'Sign in as an admin' })).toBeVisible();
  });

  test('student token cannot open the admin workspace (access denied)', async ({ page, request }) => {
    const { token } = await registerTestStudent(request);
    await setSessionToken(page, token);

    await page.goto('/admin/dashboard');

    await expect(page).toHaveURL(/\/access-denied$/);
    await expect(page.getByRole('heading', { name: /isn’t available to this account/ })).toBeVisible();
  });

  test('admin token cannot open the student workspace (access denied)', async ({ page, request }) => {
    const token = await adminTokenViaApi(request);
    await setSessionToken(page, token);

    await page.goto('/student/dashboard');

    await expect(page).toHaveURL(/\/access-denied$/);
    await expect(page.getByRole('heading', { name: /isn’t available to this account/ })).toBeVisible();
  });

  test('signed-in student is redirected away from guest-only login pages', async ({ page, request }) => {
    const { token } = await registerTestStudent(request);
    await setSessionToken(page, token);

    await page.goto('/student/login');

    await expect(page).toHaveURL(/\/student\/dashboard$/);
  });
});
