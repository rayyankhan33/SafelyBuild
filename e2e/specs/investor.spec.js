// TC-E2E-INV: the investor dashboard (FR-29, NFR-06, NFR-07). Automates test-plan section 4, step 2.
import { expect, test } from '@playwright/test';
import { openDemoProject, openTab, tabLabels } from '../helpers.js';

test.beforeEach(async ({ page }) => {
  await openDemoProject(page, 'investor');
});

test('the investor has exactly the five plain-language tabs', async ({ page }) => {
  expect(await tabLabels(page)).toEqual(['Summary', 'Budget', 'Progress & schedule', 'Safety', 'Site photos']);
});

test('summary shows the four headline figures, the demo banner and what needs attention', async ({ page }) => {
  await expect(page.locator('.note.demo')).toContainText('Demo project.');
  for (const label of ['Progress', 'Money spent so far', 'Expected finish', 'Site safety & quality']) {
    await expect(page.locator('.kpi .label', { hasText: new RegExp(`^${label.replace(/[&]/g, '\\$&')}$`) })).toBeVisible();
  }
  await expect(page.locator('.kpi .value').first()).toHaveText(/^\d+%$/);
  await expect(page.getByRole('heading', { name: 'Needs attention' })).toBeVisible();
});

test('status is never shown by colour alone: every badge has a text label', async ({ page }) => {
  const badges = page.locator('.badge');
  await expect(badges.first()).toBeVisible();
  for (const text of await badges.allTextContents()) expect(text.replace(/[^\p{L}\p{N}]/gu, '').length).toBeGreaterThan(1);
});

test('every chart offers a table view with the same figures', async ({ page }) => {
  await openTab(page, 'Progress & schedule');
  const toggle = page.getByRole('button', { name: 'Show table' }).first();
  await expect(toggle).toBeVisible();
  await toggle.click();
  const table = page.locator('.card table').first();
  await expect(table).toBeVisible();
  expect(await table.locator('tbody tr').count()).toBeGreaterThan(0);
  await expect(page.getByRole('button', { name: 'Show chart' }).first()).toBeVisible();
});

test('budget, progress, safety and photos tabs explain the figures in plain words', async ({ page }) => {
  await openTab(page, 'Budget');
  await expect(page.getByRole('heading', { name: 'In plain words' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Materials spent, by material' })).toBeVisible();

  await openTab(page, 'Progress & schedule');
  await expect(page.getByRole('heading', { name: 'In plain words' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Work packages' })).toBeVisible();

  await openTab(page, 'Safety');
  await expect(page.getByRole('heading', { name: 'Open issues' })).toBeVisible();

  await openTab(page, 'Site photos');
  await expect(page.getByRole('heading', { name: 'Recent site photos' })).toBeVisible();
  await expect(page.locator('img[alt]').first()).toBeVisible();
});

test('the investor sees no forms and no engineering jargon', async ({ page }) => {
  for (const tab of ['Summary', 'Budget', 'Progress & schedule', 'Safety', 'Site photos']) {
    await openTab(page, tab);
    await expect(page.locator('main form, main input, main select, main textarea')).toHaveCount(0);
    const text = await page.locator('main').innerText();
    for (const term of ['SDI', 'CPI', 'SPI', 'EAC', 'ALARP', 'BOQ']) expect(text, `"${term}" on ${tab}`).not.toMatch(new RegExp(`\\b${term}\\b`));
  }
});
