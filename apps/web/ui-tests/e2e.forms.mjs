// End-to-end: the engineer's SET-UP JOURNEY on a brand-new project (so the seeded demo project is not touched),
// plus on-screen figures compared with the API, plus the Overview / Evidence / Risk / Audit tabs.
// Start the app (npm run dev), then from apps/web:  node --test --test-concurrency=1 ui-tests/e2e.forms.mjs
// It leaves ONE extra project behind per run (the app has no "delete project"); npm run db:seed resets it.
// Demo database only (localhost). Never run against real data.
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { find } from './build.mjs';

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
const PASSWORD = process.env.DEMO_PASSWORD ?? 'SafelyBuild-Demo-1';
const PICK = { admin: 'Admin', engineer: 'Engineer', investor: 'Investor' }; // the "Sign in as" choice on the sign-in form
const EMAIL = { admin: 'admin@demo.safelybuild.test', engineer: 'engineer@demo.safelybuild.test', investor: 'investor@demo.safelybuild.test' };
const STAMP = Date.now().toString(36);
const NAME = `E2E Journey ${STAMP}`;
assert.ok(/^http:\/\/(localhost|127\.0\.0\.1)[:/]?/.test(BASE), `Refusing to run against ${BASE}: these tests change data and must only use a local demo database.`);

const pwPath = find('playwright');
const pw = await import(pwPath ? pathToFileURL(pwPath).href : 'playwright');
const chromium = pw.chromium ?? pw.default.chromium;
let browser;
before(async () => {
  try { assert.ok((await fetch(BASE)).ok); } catch { assert.fail(`The app is not running at ${BASE}. Start it with "npm run dev" first.`); }
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); });

async function session(role) {
  const ctx = await browser.newContext(); const page = await ctx.newPage(); const problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('response', (r) => { if (r.url().includes('/api/') && r.status() >= 500) problems.push(`server error ${r.status()} ${new URL(r.url()).pathname}`); });
  page.on('dialog', (d) => d.accept());
  await page.goto(`${BASE}/login`);
  await page.getByRole('radio', { name: PICK[role] }).check();
  await page.getByLabel('Email').fill(EMAIL[role]); await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Your projects' }).waitFor({ timeout: 15000 });
  const token = JSON.parse(await page.evaluate(() => sessionStorage.getItem('sb_session'))).token;
  const call = async (method, path, data) => { const r = await page.request.fetch(`${BASE}/api${path}`, { method, data, headers: { authorization: `Bearer ${token}` } }); return { status: r.status(), body: await r.json().catch(() => null) }; };
  return { ctx, page, problems, call };
}
const settle = async (page) => { await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(300); };
const tab = async (page, name) => { await page.getByRole('tab', { name, exact: true }).click(); await settle(page); };
const today = () => new Date().toISOString().slice(0, 10);

// ---------------------------------------------------------------------------------------------- set-up journey
describe('engineer set-up journey on a new project', () => {
  let eng; let adm; let pid;
  before(async () => { eng = await session('engineer'); adm = await session('admin'); });
  after(async () => { await eng?.ctx.close(); await adm?.ctx.close(); });

  it('creating a project: a too-short name is refused by the form; a valid one opens its page', async () => {
    const { page } = eng;
    await page.getByLabel('Name').fill('A');
    await page.getByLabel('Start date').fill(today());
    await page.getByRole('button', { name: 'Create project' }).click();
    assert.match(page.url(), /\/projects$|\/$/, 'a one-letter name must not create a project');
    await page.getByLabel('Name').fill(NAME);
    await page.getByLabel('Location').fill('Test site, Islamabad');
    await page.getByRole('button', { name: 'Create project' }).click();
    // the app adds the project to the list (it does not open it), so open it from the list
    const card = page.locator('a[href^="/p/"]').filter({ hasText: NAME });
    await card.waitFor({ timeout: 15000 });
    await card.click();
    await page.getByRole('tab').first().waitFor({ timeout: 15000 });
    pid = new URL(page.url()).pathname.split('/')[2];
    assert.ok(pid);
    assert.match(await page.locator('body').innerText(), new RegExp(NAME));
  });

  it('a new project shows "setup not finished" on the Overview and has no schedule yet', async () => {
    const { page } = eng;
    await tab(page, 'Overview');
    assert.match(await page.locator('body').innerText(), /Setup is not finished/);
    await tab(page, 'Schedule');
    assert.match(await page.locator('body').innerText(), /No schedule yet/);
  });

  it('Create estimate is disabled until there is at least one element', async () => {
    await tab(eng.page, 'Design & estimate');
    assert.equal(await eng.page.getByRole('button', { name: 'Create estimate' }).isDisabled(), true);
  });

  const form = (page) => page.locator('form').filter({ has: page.getByRole('button', { name: 'Add', exact: true }) });
  async function addElement(page, label, type, qty, dim = '2') {
    const f = form(page);
    await f.getByLabel('Label').fill(label);
    await f.getByLabel('Type').selectOption(type);
    await f.getByLabel('Quantity').fill(String(qty));
    for (const inp of await f.locator('input[type=number]').all()) {
      const lab = await inp.evaluate((e) => e.closest('label')?.innerText ?? '');
      if (/quantity|optional/i.test(lab)) continue;
      if (/f.?c/i.test(lab)) await inp.fill('25'); else await inp.fill(dim);
    }
    await f.getByRole('button', { name: 'Add', exact: true }).click();
  }

  it('adding elements: a valid footing and a masonry wall are listed; zero quantity is refused', async () => {
    const { page } = eng;
    await addElement(page, `Footing ${STAMP}`, 'footing', 4);
    await page.getByText('Element added.').waitFor({ timeout: 10000 });
    await addElement(page, `Wall ${STAMP}`, 'masonry_wall', 2, '3');
    await page.getByText('Element added.').first().waitFor();
    await settle(page);
    const body = await page.locator('body').innerText();
    assert.match(body, new RegExp(`Footing ${STAMP}`)); assert.match(body, new RegExp(`Wall ${STAMP}`));
    const before = await eng.call('GET', `/projects/${pid}/elements`);
    await addElement(page, `Bad ${STAMP}`, 'slab', 0);
    await settle(page);
    const after = await eng.call('GET', `/projects/${pid}/elements`);
    assert.equal(after.body?.elements?.length ?? after.body?.length, before.body?.elements?.length ?? before.body?.length, 'a zero-quantity element must not be saved');
    assert.doesNotMatch(await page.locator('body').innerText(), new RegExp(`Bad ${STAMP}`));
  });

  it('creating the estimate sets the project budget; the active budget on screen equals the API figure', async () => {
    const { page } = eng;
    await page.getByLabel(/Contingency/).fill('7');
    const [resp] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith(`/projects/${pid}/estimates`), { timeout: 15000 }),
      page.getByRole('button', { name: 'Create estimate' }).click(),
    ]);
    const total = Number((await resp.json()).estimate.total_pkr); // what the server says the estimate costs
    await page.getByText(/Estimate v\d+ created/).waitFor({ timeout: 15000 });
    await settle(page);
    assert.ok(total > 0, 'the server returned no estimate total');
    const expected = `PKR ${Math.round(total).toLocaleString('en-PK')}`; // the "Active budget" card shows the full figure (pkrFull in src/api.js)
    assert.ok((await page.locator('body').innerText()).includes(expected), `"${expected}" not shown as the active budget`);
    assert.match(await page.locator('body').innerText(), /Estimate breakdown/);
  });

  it('rates: saving and locking removes the form and a second lock is refused by the server', async () => {
    const { page } = eng;
    await page.getByLabel(/Labour: cost of one crew/).fill('20000');
    await page.getByLabel(/Site overheads/).fill('8');
    await page.getByRole('button', { name: 'Save and lock' }).click();
    await settle(page);
    assert.equal(await page.getByRole('button', { name: 'Save and lock' }).count(), 0, 'form must disappear once locked');
    const again = await eng.call('POST', `/projects/${pid}/cost-rates`, { crew_rate_pkr: 1, overhead_pct: 1, equipment: [] });
    assert.equal(again.status, 409);
  });

  it('generating the schedule lists tasks', async () => {
    const { page } = eng;
    await tab(page, 'Schedule');
    await page.getByLabel('Crews').fill('2');
    await page.getByRole('button', { name: /Generate schedule/ }).click();
    await page.getByText(/Schedule generated: \d+ tasks/).waitFor({ timeout: 15000 });
    assert.ok(await page.locator('tbody tr').count() > 0);
  });

  it('with set-up finished, the Overview now shows the technical status and figures that match the API', async () => {
    const { page } = eng;
    await tab(page, 'Overview');
    const { body } = await eng.call('GET', `/projects/${pid}/dashboard`);
    assert.equal(body.setup_complete, true);
    const t = await page.locator('body').innerText();
    assert.match(t, /Technical status/);
    assert.ok(t.replace(/\s/g, '').includes(`BAC${Number(body.metrics.bac).toLocaleString('en-PK')}`), 'BAC on screen differs from the API');
  });

  it('a daily crews and equipment log saves and appears under recent entries', async () => {
    const { page } = eng;
    await tab(page, 'Crews & equipment');
    await page.getByLabel('Crews on site').fill('3');
    await page.getByLabel('equipment type').first().fill('Concrete mixer');
    await page.getByLabel('count').first().fill('1');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByText(/Saved for /).waitFor({ timeout: 10000 });
    assert.match(await page.locator('body').innerText(), /Concrete mixer/);
  });

  it('an element can be removed again (journey ends with a clean list)', async () => {
    const { page } = eng;
    await tab(page, 'Design & estimate');
    const row = page.locator('tr', { hasText: `Wall ${STAMP}` });
    await row.getByRole('button', { name: 'Remove' }).click();
    await settle(page);
    assert.equal(await page.locator('tr', { hasText: `Wall ${STAMP}` }).count(), 0);
  });

  it('the administrator sees the new project and a "new project" notification that opens it', async () => {
    const { page } = adm;
    await page.goto(`${BASE}/`); await page.getByRole('heading', { name: 'Your projects' }).waitFor();
    await page.getByText(NAME).first().waitFor({ timeout: 10000 });
    assert.ok(await page.getByText(NAME).count() > 0, 'admin cannot see the new project');
    await page.getByRole('button', { name: /Notifications/ }).click();
    const item = page.getByRole('menuitem').filter({ hasText: NAME }).first();
    await item.waitFor({ timeout: 10000 });
    await item.click();
    await page.waitForURL(new RegExp(`/p/${pid}`), { timeout: 10000 });
  });

  it('the journey caused no page errors and no server errors', () => { assert.deepEqual([...eng.problems, ...adm.problems], []); });
});

// ---------------------------------------------------------------------------------------------- figures vs API
describe('figures on screen equal the API (seeded demo project)', () => {
  let inv; let eng; let pid;
  before(async () => { inv = await session('investor'); eng = await session('engineer'); await inv.page.locator('a[href^="/p/"]').filter({ hasNotText: 'E2E Journey' }).first().click(); await inv.page.getByRole('tab').first().waitFor(); pid = new URL(inv.page.url()).pathname.split('/')[2]; });
  after(async () => { await inv?.ctx.close(); await eng?.ctx.close(); });
  const nums = (s) => (s.match(/\d[\d,]*\.?\d*/g) ?? []).map((x) => x.replace(/,/g, ''));

  it('investor Summary: percent complete shown equals the API', async () => {
    const { body } = await inv.call('GET', `/projects/${pid}/dashboard`);
    const pct = Math.round(body.headline?.percent_complete ?? body.percent_complete);
    await settle(inv.page);
    assert.ok(nums(await inv.page.locator('body').innerText()).includes(String(pct)), `${pct}% not on the Summary`);
  });
  it('investor Budget: the approved budget shown equals the API', async () => {
    const { body } = await inv.call('GET', `/projects/${pid}/dashboard`);
    await tab(inv.page, 'Budget');
    const a = Math.abs(body.headline.budget.bac); // same rule as pkr() in src/api.js
    const expected = a >= 1e7 ? `PKR ${(a / 1e7).toFixed(2)} crore` : a >= 1e5 ? `PKR ${(a / 1e5).toFixed(2)} lakh` : `PKR ${Math.round(a).toLocaleString('en-PK')}`;
    assert.ok((await inv.page.locator('body').innerText()).includes(expected), `"${expected}" not on the Budget tab`);
  });
  it('engineer Overview: BAC, PV, EV and AC shown equal the API', async () => {
    const { page } = eng; await page.goto(`${BASE}/`); await page.locator('a[href^="/p/"]').filter({ hasNotText: 'E2E Journey' }).first().click(); await page.getByRole('tab').first().waitFor();
    const id = new URL(page.url()).pathname.split('/')[2];
    const { body } = await eng.call('GET', `/projects/${id}/dashboard`);
    await tab(page, 'Overview');
    const t = (await page.locator('body').innerText()).replace(/\s/g, '');
    for (const k of ['bac', 'pv', 'ev', 'ac']) assert.ok(t.includes(`${k.toUpperCase()}${Number(body.metrics[k]).toLocaleString('en-PK')}`), `${k.toUpperCase()} differs from the API`);
  });
  it('engineer Risk & safety, Evidence and Overview tabs render their headings and tables without errors', async () => {
    const { page } = eng;
    await tab(page, 'Risk & safety');
    for (const h of ['Structural Danger Index', 'Risk matrix', 'Hazards detected', 'Detected defects']) assert.ok(await page.getByRole('heading', { name: h }).count() > 0, `missing heading: ${h}`);
    await tab(page, 'Evidence');
    for (const h of ['Cameras', 'Latest frames and what was measured']) assert.ok(await page.getByRole('heading', { name: h }).count() > 0, `missing heading: ${h}`);
    assert.deepEqual(eng.problems, []);
  });
});
