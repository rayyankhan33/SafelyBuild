// TC-E2E-ADM: the administrator workspace (FR-07, FR-10, FR-31, FR-39, FR-40, FR-41).
import { expect, test } from '@playwright/test';
import { DEMO_PROJECT, USERS, openDemoProject, openTab, signIn, tabLabels } from '../helpers.js';

test('the administrator has the five administration tabs and no engineering tabs', async ({ page }) => {
  await openDemoProject(page, 'admin');
  expect(await tabLabels(page)).toEqual(['Summary', 'Cameras', 'Price book', 'Access', 'Audit log']);
});

test('cameras, price book, access and audit log are available to the administrator', async ({ page }) => {
  await openDemoProject(page, 'admin');
  await openTab(page, 'Cameras');
  await expect(page.getByRole('heading', { name: 'Install a camera' })).toBeVisible();

  await openTab(page, 'Price book');
  await expect(page.getByRole('heading', { name: 'Price book (PKR)' })).toBeVisible();
  expect(await page.locator('main input[type=number]').count()).toBeGreaterThan(0);
  await expect(page.getByRole('button', { name: 'Save price book' })).toBeEnabled();

  await openTab(page, 'Access');
  const people = page.locator('.card', { has: page.getByRole('heading', { name: 'People with access' }) });
  await expect(people).toContainText(USERS.engineer.email);
  await expect(people).toContainText(USERS.investor.email);

  await openTab(page, 'Audit log');
  await expect(page.getByRole('heading', { name: /Audit log/ })).toBeVisible();
  expect(await page.locator('main tbody tr').count()).toBeGreaterThan(0);
});

test('the notification bell lists the new-project notice for the demo project', async ({ page }) => {
  await signIn(page, 'admin');
  const bell = page.getByRole('button', { name: /^Notifications, \d+ unread$/ });
  await bell.click();
  await expect(page.getByRole('menuitem').filter({ hasText: DEMO_PROJECT }).first()).toBeVisible();
});

test('accounts: create an account, it can sign in, then delete it; no delete button on your own row', async ({ page, browser }) => {
  const stamp = Date.now();
  const email = `e2e-${stamp}@example.test`;
  const password = `E2e-${stamp}-pw`;
  await signIn(page, 'admin');
  await page.getByRole('link', { name: 'Accounts' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Accounts' })).toBeVisible();

  const ownRow = page.locator('tbody tr', { hasText: USERS.admin.email });
  await expect(ownRow.getByRole('button', { name: 'Delete' })).toHaveCount(0);

  const form = page.locator('form', { has: page.getByRole('heading', { name: 'Create an account' }) });
  await form.getByLabel('Full name').fill('E2E Investor');
  await form.getByLabel('Email').fill(email);
  await form.getByLabel(/Temporary password/).fill(password);
  await form.getByLabel('Role').selectOption('investor');
  await form.getByRole('button', { name: 'Create' }).click();
  const row = page.locator('tbody tr', { hasText: email });
  await expect(row).toBeVisible();

  // the new account signs in (in a separate browser context) and, as a non-member, sees no projects
  const ctx = await browser.newContext();
  const other = await ctx.newPage();
  await other.goto('/login');
  await other.getByRole('radio', { name: 'Investor' }).check();
  await other.getByLabel('Email').fill(email);
  await other.getByLabel('Password').fill(password);
  await other.getByRole('button', { name: 'Sign in' }).click();
  await expect(other.getByRole('heading', { name: 'Your projects' })).toBeVisible();
  await expect(other.getByRole('heading', { name: DEMO_PROJECT })).toHaveCount(0);
  await ctx.close();

  page.once('dialog', (d) => d.accept());
  await row.getByRole('button', { name: 'Delete' }).click();
  await expect(page.locator('tbody tr', { hasText: email })).toHaveCount(0);
});
