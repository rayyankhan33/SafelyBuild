// End-to-end tests of the administrator and engineer workflows on the REAL app and the seeded demo project.
// Start the app first (npm run dev), then:  node --test ui-tests/e2e.flows.mjs     (from apps/web)
// These tests CHANGE data in the demo database: they create one account, one camera, and save the price book
// (restored afterwards). Accounts and price changes are cleaned up; the test camera cannot be deleted from the
// app, so it stays until you run  npm run db:seed  again. Run against the demo database only, never real data.
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { find } from './build.mjs';

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
const PASSWORD = process.env.DEMO_PASSWORD ?? 'SafelyBuild-Demo-1';
const PICK = { admin: 'Admin', engineer: 'Engineer', investor: 'Investor' }; // the "Sign in as" choice on the sign-in form
const EMAIL = { admin: 'admin@demo.safelybuild.test', engineer: 'engineer@demo.safelybuild.test' };
const STAMP = Date.now().toString(36);
const NEW_USER = { name: `E2E Tester ${STAMP}`, email: `e2e-${STAMP}@demo.safelybuild.test`, password: 'E2e-Password-1' };

const pwPath = find('playwright');
const pw = await import(pwPath ? pathToFileURL(pwPath).href : 'playwright');
const chromium = pw.chromium ?? pw.default.chromium;
let browser;

before(async () => {
  try { const r = await fetch(BASE); assert.ok(r.ok); } catch { assert.fail(`The app is not running at ${BASE}. Start it with "npm run dev" first.`); }
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); });

async function session(role) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('response', (r) => { if (r.url().includes('/api/') && r.status() >= 500) problems.push(`server error ${r.status()} ${new URL(r.url()).pathname}`); });
  page.on('dialog', (d) => d.accept()); // the app asks "are you sure?" before deleting or locking
  await page.goto(`${BASE}/login`);
  await page.getByRole('radio', { name: PICK[role] }).check();
  await page.getByLabel('Email').fill(EMAIL[role]);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Your projects' }).waitFor({ timeout: 15000 });
  const token = JSON.parse(await page.evaluate(() => sessionStorage.getItem('sb_session'))).token;
  const call = async (method, path, data) => { const r = await page.request.fetch(`${BASE}/api${path}`, { method, data, headers: { authorization: `Bearer ${token}` } }); return { status: r.status(), body: await r.json().catch(() => null) }; };
  return { ctx, page, problems, call };
}
const settle = async (page) => { await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(300); };
async function openProject(page) {
  await page.locator('a[href^="/p/"]').first().click();
  await page.getByRole('tab').first().waitFor({ timeout: 15000 });
  return new URL(page.url()).pathname.split('/')[2];
}
const tab = async (page, name) => { await page.getByRole('tab', { name, exact: true }).click(); await settle(page); };

// ------------------------------------------------------------------------------------------------ administrator
describe('administrator workflows', () => {
  let s; let pid; let originalCement;
  before(async () => { s = await session('admin'); pid = await openProject(s.page); });
  after(async () => {
    // clean up whatever a failed run may have left behind
    try {
      const { body } = await s.call('GET', '/users');
      for (const u of body?.users ?? []) if (u.email === NEW_USER.email) await s.call('DELETE', `/users/${u.id}`);
      if (originalCement !== undefined) { const { body: pb } = await s.call('GET', '/price-book'); await s.call('PUT', '/price-book', { ...pb.rates, CEMENT: originalCement }); }
    } catch { /* best effort */ }
    await s?.ctx.close();
  });

  it('accounts: create an investor, see it listed, a duplicate email is refused', async () => {
    const { page } = s;
    await page.getByRole('link', { name: 'Accounts' }).click();
    await page.getByRole('heading', { name: 'Accounts' }).waitFor();
    await page.getByLabel('Full name').fill(NEW_USER.name);
    await page.getByLabel('Email').fill(NEW_USER.email);
    await page.getByLabel('Temporary password (8+ characters)').fill(NEW_USER.password);
    await page.getByLabel('Role').selectOption('investor');
    await page.getByRole('button', { name: 'Create', exact: true }).click();
    await page.getByRole('status').filter({ hasText: `Created ${NEW_USER.name}` }).waitFor();
    assert.equal(await page.getByRole('row').filter({ hasText: NEW_USER.email }).count(), 1);
    // same email again
    await page.getByLabel('Full name').fill(`${NEW_USER.name} again`);
    await page.getByLabel('Email').fill(NEW_USER.email);
    await page.getByLabel('Temporary password (8+ characters)').fill(NEW_USER.password);
    await page.getByRole('button', { name: 'Create', exact: true }).click();
    await page.getByRole('alert').filter({ hasText: /./ }).first().waitFor();
    assert.equal(await page.getByRole('row').filter({ hasText: NEW_USER.email }).count(), 1, 'duplicate account must not be created');
  });

  it('accounts: the administrator cannot delete their own account (no Delete on the "you" row)', async () => {
    const own = s.page.getByRole('row').filter({ hasText: EMAIL.admin });
    assert.equal(await own.count(), 1);
    assert.equal(await own.getByRole('button', { name: 'Delete' }).count(), 0);
  });

  it('project access: add the new investor to the demo project, then remove them', async () => {
    const { page } = s;
    await page.getByRole('link', { name: 'All projects' }).click();
    await openProject(page);
    await tab(page, 'Access');
    const label = `${NEW_USER.name} (investor)`;
    await page.getByLabel('Add a person').selectOption({ label });
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    const row = page.getByRole('row').filter({ hasText: NEW_USER.email });
    await row.waitFor();
    await row.getByRole('button', { name: 'Remove' }).click();
    await row.waitFor({ state: 'detached' });
    assert.equal(await page.getByLabel('Add a person').locator('option', { hasText: NEW_USER.name }).count(), 1, 'removed person is offered again');
  });

  it('accounts: delete the new account (confirm dialog accepted); it disappears from the list', async () => {
    const { page } = s;
    await page.getByRole('link', { name: 'Accounts' }).click();
    const row = page.getByRole('row').filter({ hasText: NEW_USER.email });
    await row.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('status').filter({ hasText: `Deleted ${NEW_USER.name}` }).waitFor();
    assert.equal(await page.getByRole('row').filter({ hasText: NEW_USER.email }).count(), 0);
  });

  it('price book: a change is saved and survives leaving the tab; the old price is restored afterwards', async () => {
    const { page } = s;
    await page.getByRole('link', { name: 'All projects' }).click();
    await openProject(page);
    await tab(page, 'Price book');
    const cement = page.getByLabel(/^cement/i);
    originalCement = Number(await cement.inputValue());
    assert.ok(originalCement > 0, 'seeded cement price should be positive');
    await cement.fill(String(originalCement + 1));
    await page.getByRole('button', { name: 'Save price book' }).click();
    await page.getByRole('status').filter({ hasText: 'Price book saved' }).waitFor();
    await tab(page, 'Summary'); await tab(page, 'Price book');
    assert.equal(Number(await page.getByLabel(/^cement/i).inputValue()), originalCement + 1);
    await page.getByLabel(/^cement/i).fill(String(originalCement));
    await page.getByRole('button', { name: 'Save price book' }).click();
    await page.getByRole('status').filter({ hasText: 'Price book saved' }).waitFor();
    originalCement = undefined; // restored
  });

  it('price book: a negative price is refused', async () => {
    const { page } = s;
    const cement = page.getByLabel(/^cement/i);
    const before = await cement.inputValue();
    await cement.fill('-5');
    await page.getByRole('button', { name: 'Save price book' }).click();
    // the browser blocks it (min=0) or the API returns an error; either way no success message
    await page.waitForTimeout(500);
    assert.equal(await page.getByRole('status').filter({ hasText: 'Price book saved' }).count(), 0);
    await cement.fill(before);
  });

  it('cameras: install one; its key is shown once and gone after leaving the tab; disable and enable work', async () => {
    const { page } = s;
    await tab(page, 'Cameras');
    const name = `E2E camera ${STAMP}`;
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Create camera' }).click();
    const key = page.locator('code').first();
    await key.waitFor();
    assert.ok((await key.innerText()).trim().length >= 16, 'a real secret key is displayed');
    assert.match(await page.locator('.alert.warning').innerText(), /shown once/);
    await tab(page, 'Summary'); await tab(page, 'Cameras');
    assert.equal(await page.locator('code').count(), 0, 'the key must not be shown again');
    const row = page.getByRole('row').filter({ hasText: name });
    assert.equal(await row.count(), 1);
    await row.getByRole('button', { name: 'Disable' }).click();
    await row.getByRole('button', { name: 'Enable' }).waitFor();
    await row.getByRole('button', { name: 'Enable' }).click();
    await row.getByRole('button', { name: 'Disable' }).waitFor();
  });

  it('cameras: a zone camera cannot be created without choosing the element it watches', async () => {
    const { page } = s;
    await page.getByLabel('Name').fill(`E2E zone ${STAMP}`);
    await page.getByLabel('Type').selectOption('zone');
    await page.getByRole('button', { name: 'Create camera' }).click();
    await page.waitForTimeout(400);
    assert.equal(await page.getByRole('row').filter({ hasText: `E2E zone ${STAMP}` }).count(), 0);
  });

  it('notification bell: shows an unread count, opens a menu, closes when clicking elsewhere', async () => {
    const { page } = s;
    const bell = page.getByRole('button', { name: /^Notifications, \d+ unread$/ });
    await bell.waitFor();
    await bell.click();
    const menu = page.getByRole('menu');
    await menu.waitFor();
    assert.match(await menu.innerText(), /Notifications/);
    assert.equal(await bell.getAttribute('aria-expanded'), 'true');
    await page.locator('h1').first().click();
    await menu.waitFor({ state: 'detached' });
  });

  it('whole run: no page errors and no 5xx responses', () => assert.deepEqual(s.problems, []));
});

// ------------------------------------------------------------------------------------------------ engineer
describe('engineer workflows', () => {
  let s; let pid;
  before(async () => { s = await session('engineer'); pid = await openProject(s.page); });
  after(async () => { await s?.ctx.close(); });

  it('design: the bill of quantities is shown, and material prices are read-only for the engineer', async () => {
    const { page } = s;
    await tab(page, 'Design & estimate');
    await page.getByRole('heading', { name: 'Bill of quantities' }).waitFor();
    const prices = page.locator('.card', { has: page.getByRole('heading', { name: 'Material prices (PKR)' }) });
    assert.equal(await prices.locator('input, select').count(), 0, 'engineer must not be able to edit prices');
  });

  it('rates lock: once saved, the screen shows them as locked, offers no way to change them, and the API refuses a second entry (409)', async (t) => {
    const { page, call } = s;
    await page.getByRole('heading', { name: 'Labour, equipment and overheads' }).waitFor();
    if (await page.getByRole('button', { name: 'Save and lock' }).count()) {
      return t.skip('This project has no rates yet; saving them would lock them for good, so this test does not do it. Enter them by hand once, then rerun.');
    }
    assert.match(await page.locator('.card', { has: page.getByRole('heading', { name: 'Labour, equipment and overheads' }) }).innerText(), /locked/i);
    assert.equal(await page.getByRole('button', { name: 'Save and lock' }).count(), 0);
    const second = await call('POST', `/projects/${pid}/cost-rates`, { crew_rate_pkr: 1, overhead_pct: 1, equipment: [] });
    assert.equal(second.status, 409);
  });

  it('crews & equipment: the only daily entry; no field for progress, materials, defects or hazards', async () => {
    const { page } = s;
    await tab(page, 'Crews & equipment');
    await page.getByRole('heading', { name: 'Crews and equipment' }).waitFor();
    const labels = await page.locator('input, select, textarea').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') ?? e.closest('label')?.innerText ?? e.placeholder ?? '').toLowerCase()));
    assert.ok(labels.some((l) => l.includes('crews')), 'crew count field present');
    assert.deepEqual(labels.filter((l) => /progress|material|stock|spend|defect|hazard|percent/.test(l)), []);
  });

  it('schedule: the what-if pace slider changes the sentence in plain words', async (t) => {
    const { page } = s;
    await tab(page, 'Schedule');
    const slider = page.locator('input[type=range][aria-label="Future pace factor"]');
    if (!(await slider.count())) return t.skip('No model forecast on this project, so there is no slider to test.');
    await slider.fill('1.2');
    await page.getByText(/20% faster/).waitFor();
    await slider.fill('0.8');
    await page.getByText(/20% slower/).waitFor();
    await slider.fill('1');
    await page.getByText(/pace from today is unchanged/).waitFor();
  });

  it('schedule: "Explain this forecast" opens and shows its text', async (t) => {
    const { page } = s;
    const summary = page.getByText('Explain this forecast');
    if (!(await summary.count())) return t.skip('No forecast on this project.');
    await summary.click();
    assert.equal(await page.locator('details[open]').count() >= 1, true);
  });

  it('test footage: upload control accepts only video and image types; analysis cannot start with no file', async () => {
    const { page } = s;
    await tab(page, 'Test footage');
    const file = page.locator('input[type=file]');
    assert.match(await file.getAttribute('accept'), /video\/\*/);
    assert.equal(await page.getByRole('button', { name: 'Start analysis' }).isDisabled(), true);
  });

  it('engineer is refused administrator-only actions through the API', async () => {
    const { call } = s;
    assert.ok([401, 403].includes((await call('PUT', '/price-book', { CEMENT: 1 })).status), 'price book is admin-only');
    assert.ok([401, 403].includes((await call('POST', '/users', { full_name: 'x', email: 'x@x.test', password: 'password1', role: 'investor' })).status), 'accounts are admin-only');
    assert.ok([401, 403, 404].includes((await call('POST', `/projects/${pid}/cameras`, { name: 'nope', kind: 'overview' })).status), 'cameras are admin-only');
  });

  it('whole run: no page errors and no 5xx responses', () => assert.deepEqual(s.problems, []));
});
