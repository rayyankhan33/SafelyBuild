// End-to-end smoke test: the REAL app (web + API + database) with the seeded demo project, in real Chromium.
// Start the app first in another terminal:  npm run dev      (wait until it prints the web address)
// Run:  npm run test:e2e        (optional: E2E_BASE_URL=http://localhost:5173 to point elsewhere)
// For each of the three demo roles it signs in through the form, opens the demo project, checks the role sees exactly
// its own tabs, opens every tab, and fails on any page error, server error (5xx) or error panel.
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { find } from './build.mjs';

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
const PASSWORD = process.env.DEMO_PASSWORD ?? 'SafelyBuild-Demo-1';
const PICK = { admin: 'Admin', engineer: 'Engineer', investor: 'Investor' }; // the "Sign in as" choice on the sign-in form
const ROLES = {
  investor: { email: 'investor@demo.safelybuild.test', tabs: ['Summary', 'Budget', 'Progress & schedule', 'Safety', 'Site photos'] },
  engineer: { email: 'engineer@demo.safelybuild.test', tabs: ['Overview', 'Design & estimate', 'Schedule', 'Crews & equipment', 'Evidence', 'Risk & safety', 'Test footage'] },
  admin: { email: 'admin@demo.safelybuild.test', tabs: ['Summary', 'Cameras', 'Price book', 'Access', 'Audit log'] },
};

const pwPath = find('playwright');
const pw = await import(pwPath ? pathToFileURL(pwPath).href : 'playwright');
const chromium = pw.chromium ?? pw.default.chromium;
let browser;

before(async () => {
  try { const r = await fetch(BASE); assert.ok(r.ok); } catch { assert.fail(`The app is not running at ${BASE}. Start it with "npm run dev" and wait for the web address, then run this again.`); }
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); });

/** A fresh browser context per role, collecting everything that should never happen. */
async function session(role) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('response', (r) => { if (r.url().includes('/api/') && r.status() >= 500) problems.push(`server error ${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });
  await page.goto(`${BASE}/login`);
  await page.getByRole('radio', { name: PICK[role] }).check();
  await page.getByLabel('Email').fill(ROLES[role].email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Your projects' }).waitFor({ timeout: 15000 });
  return { ctx, page, problems };
}
const settle = async (page) => { await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(300); };

for (const role of Object.keys(ROLES)) {
  describe(`${role}: real sign-in, demo project, every tab`, () => {
    let s; let projectId;
    before(async () => { s = await session(role); });
    after(async () => { await s?.ctx.close(); });

    it('sees the demo project and the right project-list controls', async () => {
      const { page } = s;
      assert.ok(await page.locator('a[href^="/p/"]').count() >= 1, 'no project listed');
      assert.equal(await page.getByRole('heading', { name: 'Start a new project' }).count(), role === 'engineer' ? 1 : 0);
      assert.equal(await page.getByRole('link', { name: 'Accounts' }).count(), role === 'admin' ? 1 : 0);
    });

    it('opens the project and shows exactly its own tabs', async () => {
      const { page } = s;
      await page.locator('a[href^="/p/"]').first().click();
      await page.getByRole('tab').first().waitFor({ timeout: 15000 });
      projectId = new URL(page.url()).pathname.split('/')[2];
      const shown = (await page.getByRole('tab').allInnerTexts()).map((t) => t.trim()).filter((t) => !/^AI /.test(t)); // AI tabs appear only when the assistant is switched on
      assert.deepEqual(shown, ROLES[role].tabs);
    });

    for (const tab of ROLES[role].tabs) {
      it(`tab "${tab}" opens with content and no error`, async () => {
        const { page, problems } = s;
        const before = problems.length;
        await page.getByRole('tab', { name: tab, exact: true }).click();
        await settle(page);
        assert.equal(await page.getByRole('tab', { name: tab, exact: true }).getAttribute('aria-selected'), 'true');
        const body = await page.locator('#root').innerText();
        assert.ok(body.trim().length > 200, `tab "${tab}" looks empty`);
        assert.doesNotMatch(body, /Something went wrong/, `tab "${tab}" shows an error panel`);
        assert.deepEqual(problems.slice(before), []);
      });
    }

    it('is refused the actions that belong to other roles (API level, with this user\'s own token)', async () => {
      const { page } = s;
      const token = JSON.parse(await page.evaluate(() => sessionStorage.getItem('sb_session'))).token;
      const call = async (method, path, data) => (await page.request.fetch(`${BASE}/api${path}`, { method, data, headers: { authorization: `Bearer ${token}` } })).status();
      // a user session can never submit camera frames (cameras only)
      assert.equal(await call('POST', '/ingest/frame'), 401);
      // only an engineer may create a project
      if (role !== 'engineer') assert.ok([401, 403].includes(await call('POST', '/projects', { name: 'Should not exist', location: 'x', start_date: '2026-12-01' })), 'create project must be refused');
      // there is no route to type progress, materials or hazards
      for (const p of ['progress', 'materials', 'hazards']) assert.equal(await call('POST', `/projects/${projectId}/${p}`, {}), 404, `POST /${p} should not exist`);
    });

    it('signs out and the next page needs a sign-in', async () => {
      const { page } = s;
      await page.getByRole('button', { name: 'Sign out' }).click();
      await page.getByRole('radio', { name: 'Investor' }).waitFor(); // the sign-in form starts with "Sign in as"
      await page.goto(`${BASE}/p/${projectId}`);
      await page.getByRole('radio', { name: 'Investor' }).waitFor();
    });

    it('whole run: no page errors and no 5xx responses', () => assert.deepEqual(s.problems, []));
  });
}
