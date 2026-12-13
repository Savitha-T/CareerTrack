import { expect, test } from '@playwright/test';
import { adminLoginViaUi, adminTokenViaApi, loginViaUi, registerTestStudent, setSessionToken, adminCreds } from './helpers.js';

test.describe('Student login and dashboard', () => {
  test('student can sign in through the UI and land on the dashboard', async ({ page, request }) => {
    const { credentials } = await registerTestStudent(request);

    await loginViaUi(page, { ...credentials, submitLabel: 'Sign in as a student' });

    await expect(page).toHaveURL(/\/student\/dashboard$/);
    await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible();
    await expect(page.getByText('Profile completion')).toBeVisible();
    await expect(page.getByText('Applications', { exact: true }).first()).toBeVisible();
  });

  test('student dashboard shows overview sections for a signed-in student', async ({ page, request }) => {
    const { token } = await registerTestStudent(request);
    await setSessionToken(page, token);

    await page.goto('/student/dashboard');

    await expect(page.getByRole('heading', { name: /Welcome back/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Application status' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Keep moving forward' })).toBeVisible();
    await expect(page.getByText('Recent applications')).toBeVisible();
    // Heading is exactly "Upcoming interviews" (metric label + empty state also contain the phrase).
    await expect(page.getByRole('heading', { name: 'Upcoming interviews', exact: true })).toBeVisible();
  });
});

test.describe('Admin login and dashboard', () => {
  test('admin can sign in through the UI and land on the admin dashboard', async ({ page }) => {
    await adminLoginViaUi(page, adminCreds);

    await expect(page).toHaveURL(/\/admin\/dashboard$/);
    await expect(page.getByRole('heading', { name: 'Admin dashboard' })).toBeVisible();
    await expect(page.getByText('Students', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Opportunities', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Application trends')).toBeVisible();
  });

  test('admin dashboard renders operational metrics for a signed-in admin', async ({ page, request }) => {
    const token = await adminTokenViaApi(request);
    await setSessionToken(page, token);

    await page.goto('/admin/dashboard');

    await expect(page.getByRole('heading', { name: 'Admin dashboard' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Application trends' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Recent applications' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Recruitment overview' })).toBeVisible();
  });
});
