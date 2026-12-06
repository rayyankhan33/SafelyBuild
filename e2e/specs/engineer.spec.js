// TC-E2E-ENG: the engineer workspace (FR-04 to FR-09, FR-21, FR-26, FR-30, NFR-02).
// Automates test-plan section 4, steps 3, 4 and 8.
import { expect, test } from '@playwright/test';
import { openDemoProject, openTab, tabLabels } from '../helpers.js';

test.beforeEach(async ({ page }) => {
  await openDemoProject(page, 'engineer');
});

test('the engineer has the seven technical tabs', async ({ page }) => {
  expect(await tabLabels(page)).toEqual(['Overview', 'Design & estimate', 'Schedule', 'Crews & equipment', 'Evidence', 'Risk & safety', 'Test footage']);
  await expect(page.locator('.note.demo')).toContainText('Demo project.');
  await expect(page.getByRole('heading', { name: 'Technical status' })).toBeVisible();
});

test('design & estimate shows the bill of quantities and the cost estimate; prices are read-only', async ({ page }) => {
  await openTab(page, 'Design & estimate');
  await expect(page.getByRole('heading', { name: 'Bill of quantities' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Cost estimate' })).toBeVisible();
  const prices = page.locator('.card', { has: page.getByRole('heading', { name: 'Material prices (PKR)' }) });
  if (await prices.count()) await expect(prices.locator('input:not([disabled]):not([readonly])')).toHaveCount(0);
});

test('schedule shows the baseline and the completion forecast with its explanation', async ({ page }) => {
  await openTab(page, 'Schedule');
  await expect(page.getByRole('heading', { name: 'Baseline schedule' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Model forecast (experimental)' })).toBeVisible();
  const explain = page.getByText('Explain this forecast');
  await expect(explain).toBeVisible();
  await explain.click();
});

test('crews & equipment is the only daily entry: nothing lets a person type progress, materials or hazards', async ({ page }) => {
  await openTab(page, 'Crews & equipment');
  await expect(page.getByRole('heading', { name: 'Crews and equipment' })).toBeVisible();
  for (const tab of ['Overview', 'Design & estimate', 'Schedule', 'Crews & equipment', 'Evidence', 'Risk & safety']) {
    await openTab(page, tab);
    const labels = (await page.locator('main label').allInnerTexts()).join(' | ').toLowerCase();
    for (const word of ['percent complete', 'progress', 'material used', 'hazard', 'defect']) expect(labels, `input "${word}" on ${tab}`).not.toContain(word);
  }
});

test('evidence lists cameras with their health and the latest measured frames', async ({ page }) => {
  await openTab(page, 'Evidence');
  await expect(page.getByRole('heading', { name: 'Cameras' })).toBeVisible();
  const cameras = page.locator('.card', { has: page.getByRole('heading', { name: 'Cameras' }) }).locator('tbody tr');
  expect(await cameras.count()).toBeGreaterThan(0);
  await expect(page.getByRole('heading', { name: 'Latest frames and what was measured' })).toBeVisible();
  await expect(page.getByText('No frames received yet.')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /install a camera/i })).toHaveCount(0);
});

test('risk & safety shows the danger index, the risk matrix and read-only hazards', async ({ page }) => {
  await openTab(page, 'Risk & safety');
  await expect(page.getByRole('heading', { name: 'Structural Danger Index' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Risk matrix' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Hazards detected' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Detected defects' })).toBeVisible();
  await expect(page.locator('main form')).toHaveCount(0);
});
