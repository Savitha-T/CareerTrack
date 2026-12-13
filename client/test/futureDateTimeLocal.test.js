import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { futureDateTimeLocal } from '../src/utils/display.js';

const LOCAL_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

test('futureDateTimeLocal returns a valid local datetime ~10 minutes ahead', () => {
  const before = Date.now();
  const value = futureDateTimeLocal();
  const after = Date.now();

  assert.match(value, LOCAL_DATETIME);
  const parsed = new Date(value).getTime();
  assert.ok(Number.isFinite(parsed), `parsed time should be finite: ${value}`);
  assert.ok(parsed >= before + 9 * 60 * 1000, `should be at least ~9m ahead (${value})`);
  assert.ok(parsed <= after + 11 * 60 * 1000, `should be at most ~11m ahead (${value})`);
});

test('futureDateTimeLocal honours an explicit offset', () => {
  const value = futureDateTimeLocal(24 * 60);
  assert.match(value, LOCAL_DATETIME);
  const diffMinutes = Math.round((new Date(value).getTime() - Date.now()) / 60000);
  assert.ok(Math.abs(diffMinutes - 24 * 60) <= 1, `expected ~1440m ahead, got ${diffMinutes}m`);
});

test('announcement editor regression: page renders without ReferenceError (static guard)', () => {
  const page = readFileSync(new URL('../src/pages/admin/AdminAnnouncementsPage.jsx', import.meta.url), 'utf8');
  const utils = readFileSync(new URL('../src/utils/display.js', import.meta.url), 'utf8');

  // The crash: futureDateTimeLocal() was called but never defined/imported.
  assert.match(page, /min=\{futureDateTimeLocal\(\)\}/, 'editor still binds the expires-at minimum');
  assert.match(
    page,
    /import\s*\{[^}]*futureDateTimeLocal[^}]*\}\s*from\s*['"]\.\.\/\.\.\/utils\/display\.js['"]/,
    'AdminAnnouncementsPage must import futureDateTimeLocal from utils/display'
  );
  assert.match(
    utils,
    /export\s+function\s+futureDateTimeLocal\s*\(/,
    'utils/display must export futureDateTimeLocal'
  );
  // No stale private copy left behind in the opportunity form.
  const form = readFileSync(
    new URL('../src/pages/admin/AdminOpportunityFormPage.jsx', import.meta.url),
    'utf8'
  );
  assert.doesNotMatch(form, /function\s+futureDateTimeLocal\s*\(/, 'opportunity form must use the shared helper');
  assert.match(
    form,
    /import\s*\{[^}]*futureDateTimeLocal[^}]*\}\s*from\s*['"]\.\.\/\.\.\/utils\/display\.js['"]/,
    'opportunity form imports the shared helper'
  );
});
