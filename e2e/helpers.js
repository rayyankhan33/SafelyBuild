// Shared helpers for the end-to-end specs.
import { expect } from '@playwright/test';

// Demo accounts created by the seed (apps/api/src/db/seed.js, docs/demo-accounts.md). Local demo only.
export const PASSWORD = process.env.DEMO_PASSWORD || 'SafelyBuild-Demo-1';
export const USERS = {
  investor: { email: 'investor@demo.safelybuild.test', name: 'Bilal Chaudhry', role: 'Investor', pick: 'Investor' },
  engineer: { email: 'engineer@demo.safelybuild.test', name: 'Ayesha Malik', role: 'Site engineer', pick: 'Engineer' },
  admin: { email: 'admin@demo.safelybuild.test', name: 'Demo Admin', role: 'Administrator', pick: 'Admin' },
};
export const DEMO_PROJECT = 'Margalla Heights - Residential Block A';

/** Sign in through the login form and wait for the project list. */
export async function signIn(page, who) {
  await page.goto('/login');
  await page.getByRole('radio', { name: USERS[who].pick }).check(); // "Sign in as"
  await page.getByLabel('Email').fill(USERS[who].email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Your projects' })).toBeVisible();
}

/** Sign in, then open the demo project from the list. */
export async function openDemoProject(page, who) {
  await signIn(page, who);
  await page.getByRole('heading', { name: DEMO_PROJECT }).click();
  await expect(page).toHaveURL(/\/p\/[0-9a-f-]+/);
  await expect(page.getByRole('heading', { level: 1, name: DEMO_PROJECT })).toBeVisible();
}

/** Open a workspace tab by its label. */
export async function openTab(page, label) {
  await page.getByRole('tab', { name: label, exact: true }).click();
  await expect(page.getByRole('tab', { name: label, exact: true })).toHaveAttribute('aria-selected', 'true');
}

/** Labels of the workspace tabs, in order. */
export async function tabLabels(page) {
  return (await page.getByRole('tab').allTextContents()).map((t) => t.trim());
}

/** Token for API calls made directly (the same login endpoint the UI uses). */
export async function apiToken(request, who) {
  const res = await request.post('/api/auth/login', { data: { email: USERS[who].email, password: PASSWORD } });
  expect(res.status(), `login as ${who}`).toBe(200);
  return (await res.json()).token;
}

/** The demo project's id, read through the API as the given user. */
export async function demoProjectId(request, token) {
  const res = await request.get('/api/projects', { headers: { authorization: `Bearer ${token}` } });
  expect(res.status()).toBe(200);
  const p = (await res.json()).projects.find((x) => x.name === DEMO_PROJECT);
  expect(p, 'demo project exists').toBeTruthy();
  return p.id;
}
