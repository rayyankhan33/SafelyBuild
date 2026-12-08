// TC-E2E-AUTH: sign-in, sign-out, protected routes and the role shown in the top bar (FR-01, FR-03, FR-43).
import { expect, test } from '@playwright/test';
import { DEMO_PROJECT, PASSWORD, USERS, signIn } from '../helpers.js';

test('a signed-out visitor is sent to the login page', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});

test('a wrong password is refused and the user stays on the login page', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('radio', { name: USERS.investor.pick }).check();
  await page.getByLabel('Email').fill(USERS.investor.email);
  await page.getByLabel('Password').fill(`${PASSWORD}-wrong`);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});

for (const who of Object.keys(USERS)) {
  test(`${who} signs in, sees their name and role, and the demo project`, async ({ page }) => {
    await signIn(page, who);
    const chip = page.locator('.user-chip');
    await expect(chip).toContainText(USERS[who].name);
    await expect(chip).toContainText(USERS[who].role);
    await expect(page.getByRole('heading', { name: DEMO_PROJECT })).toBeVisible();
  });
}

test('signing out clears the session', async ({ page }) => {
  await signIn(page, 'engineer');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
});

test('only engineers can start a project; only administrators manage accounts', async ({ page }) => {
  await signIn(page, 'engineer');
  await expect(page.getByRole('heading', { name: 'Start a new project' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Accounts' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await signIn(page, 'admin');
  await expect(page.getByRole('heading', { name: 'Start a new project' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Accounts' })).toBeVisible();

  await page.getByRole('button', { name: 'Sign out' }).click();
  await signIn(page, 'investor');
  await expect(page.getByRole('heading', { name: 'Start a new project' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Accounts' })).toHaveCount(0);
});
