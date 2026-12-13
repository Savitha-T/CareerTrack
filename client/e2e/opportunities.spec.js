import { expect, test } from '@playwright/test';
import { adminTokenViaApi, futureDateTimeLocal, registerTestStudent, setSessionToken } from './helpers.js';

async function createDraftViaUi(page, { kind, title, company }) {
  const isJob = kind === 'jobs';
  await page.goto(`/admin/${kind}/new`);
  await expect(page.getByRole('heading', { name: `Create ${isJob ? 'job' : 'internship'}` })).toBeVisible();

  await page.getByLabel('Opportunity title').fill(title);
  await page.getByLabel('Company', { exact: true }).fill(company);
  await page.getByLabel('Location').fill('E2E City');
  await page.getByLabel('Description').fill('Browser-test draft description.');
  await page.getByLabel('Application deadline').fill(futureDateTimeLocal(30));

  if (isJob) {
    await page.getByLabel('Employment type').selectOption('full-time');
    await page.getByLabel('Experience level').selectOption('entry');
  } else {
    await page.getByLabel('Duration (weeks)').fill('12');
    await page.getByLabel('Internship type').selectOption('full-time');
  }

  await page.getByRole('button', { name: 'Save as draft' }).click();

  await expect(page).toHaveURL(new RegExp(`/admin/${kind}$`));
  await expect(page.getByRole('status').filter({ hasText: 'saved as a draft' })).toBeVisible();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  // The new card should show the draft state (status badge text "Draft").
  await expect(page.getByText('Draft').first()).toBeVisible();
}

test.describe('Admin creates drafts through the UI', () => {
  test('admin can create and save a job draft', async ({ page, request }) => {
    const token = await adminTokenViaApi(request);
    await setSessionToken(page, token);

    const stamp = Date.now();
    await createDraftViaUi(page, {
      kind: 'jobs',
      title: `E2E Job Draft ${stamp}`,
      company: `E2E Test Co ${stamp}`,
    });
  });

  test('admin can create and save an internship draft', async ({ page, request }) => {
    const token = await adminTokenViaApi(request);
    await setSessionToken(page, token);

    const stamp = Date.now();
    await createDraftViaUi(page, {
      kind: 'internships',
      title: `E2E Internship Draft ${stamp}`,
      company: `E2E Test Co ${stamp}`,
    });
  });
});

test.describe('Student opportunity visibility', () => {
  test('student sees the published opportunities list', async ({ page, request }) => {
    const { token } = await registerTestStudent(request);
    await setSessionToken(page, token);

    await page.goto('/student/jobs');

    await expect(page.getByRole('heading', { name: 'Find your next role' })).toBeVisible();
    await expect(page.getByLabel('Search')).toBeVisible();
  });

  test('draft created by admin is not visible to students', async ({ page, request }) => {
    // 1) Admin creates a uniquely-titled draft via the UI.
    const adminToken = await adminTokenViaApi(request);
    await setSessionToken(page, adminToken);
    const stamp = Date.now();
    const title = `E2E Hidden Draft ${stamp}`;
    await createDraftViaUi(page, {
      kind: 'jobs',
      title,
      company: `E2E Hidden Co ${stamp}`,
    });

    // 2) A fresh student must not see that draft in the student list.
    const { token } = await registerTestStudent(request);
    await setSessionToken(page, token);
    await page.goto('/student/jobs');

    await expect(page.getByRole('heading', { name: 'Find your next role' })).toBeVisible();
    await expect(page.getByRole('heading', { name: title })).toHaveCount(0);
    await expect(page.getByText(title)).toHaveCount(0);
  });
});
