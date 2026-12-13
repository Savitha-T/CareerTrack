import { expect, test } from '@playwright/test';
import { adminTokenViaApi, futureDateTimeLocal, setSessionToken } from './helpers.js';

test.describe('Regression: admin announcement editor (futureDateTimeLocal crash)', () => {
  test('create announcement editor renders and saves a draft', async ({ page, request }) => {
    const token = await adminTokenViaApi(request);
    await setSessionToken(page, token);

    const stamp = Date.now();
    const title = `E2E Announcement ${stamp}`;

    await page.goto('/admin/announcements/new');
    await expect(page.getByRole('heading', { name: 'Create announcement' })).toBeVisible();
    await expect(page.getByLabel('Announcement title')).toBeVisible();
    await expect(page.getByLabel('Expires at (optional)')).toBeVisible();

    await page.getByLabel('Announcement title').fill(title);
    await page.getByLabel('Content').fill('Browser regression test announcement.');
    await page.getByLabel('Expires at (optional)').fill(futureDateTimeLocal(30));
    await page.getByRole('button', { name: 'Save as draft' }).click();

    await expect(page).toHaveURL(/\/admin\/announcements$/);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
  });
});

test.describe('Regression: publishing long-titled opportunities', () => {
  test('job with a 160-character title publishes successfully', async ({ page, request }) => {
    const token = await adminTokenViaApi(request);
    await setSessionToken(page, token);

    const stamp = Date.now();
    const title = `E2E Long Job ${stamp}`.padEnd(160, 'x');

    await page.goto('/admin/jobs/new');
    await page.getByLabel('Opportunity title').fill(title);
    await page.getByLabel('Company', { exact: true }).fill(`E2E Long Co ${stamp}`);
    await page.getByLabel('Description').fill('Long-title publish regression draft.');
    await page.getByLabel('Application deadline').fill(futureDateTimeLocal(30));
    await page.getByRole('button', { name: 'Save as draft' }).click();

    await expect(page).toHaveURL(/\/admin\/jobs$/);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();

    const card = page.locator('article').filter({ has: page.getByRole('heading', { name: title }) });
    await card.getByRole('button', { name: 'Publish' }).click();
    await expect(card.getByText('Published', { exact: true })).toBeVisible();
    await expect(card.getByRole('button', { name: 'Unpublish' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });

  test('internship with a 160-character title publishes successfully', async ({ page, request }) => {
    const token = await adminTokenViaApi(request);
    await setSessionToken(page, token);

    const stamp = Date.now();
    const title = `E2E Long Intern ${stamp}`.padEnd(160, 'y');

    await page.goto('/admin/internships/new');
    await page.getByLabel('Opportunity title').fill(title);
    await page.getByLabel('Company', { exact: true }).fill(`E2E Long Co ${stamp}`);
    await page.getByLabel('Description').fill('Long-title publish regression draft.');
    await page.getByLabel('Application deadline').fill(futureDateTimeLocal(30));
    await page.getByLabel('Duration (weeks)').fill('12');
    await page.getByRole('button', { name: 'Save as draft' }).click();

    await expect(page).toHaveURL(/\/admin\/internships$/);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();

    const card = page.locator('article').filter({ has: page.getByRole('heading', { name: title }) });
    await card.getByRole('button', { name: 'Publish' }).click();
    await expect(card.getByText('Published', { exact: true })).toBeVisible();
    await expect(card.getByRole('button', { name: 'Unpublish' })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});
