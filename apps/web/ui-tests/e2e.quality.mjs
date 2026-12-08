// Real-app quality checks: every tab of every role at phone size, in dark mode, with accessibility checks, in each browser installed.
// Read-only (no data changes). Start the app (npm run dev), then from apps/web:
//   node --test --test-concurrency=1 ui-tests/e2e.quality.mjs
// Other browsers: npx playwright install firefox webkit   then   E2E_BROWSERS=chromium,firefox,webkit node --test ...
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { find } from './build.mjs';
import { a11yProblems, contrastReport, overflowProblems } from './quality-checks.mjs';

const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
const PASSWORD = process.env.DEMO_PASSWORD ?? 'SafelyBuild-Demo-1';
const PICK = { admin: 'Admin', engineer: 'Engineer', investor: 'Investor' }; // the "Sign in as" choice on the sign-in form
const EMAIL = { investor: 'investor@demo.safelybuild.test', engineer: 'engineer@demo.safelybuild.test', admin: 'admin@demo.safelybuild.test' };
const BROWSERS = (process.env.E2E_BROWSERS ?? 'chromium').split(',').map((s) => s.trim());
const pwPath = find('playwright');
const pw = await import(pwPath ? pathToFileURL(pwPath).href : 'playwright');
const lib = (n) => pw[n] ?? pw.default?.[n];

before(async () => { try { assert.ok((await fetch(BASE)).ok); } catch { assert.fail(`The app is not running at ${BASE}. Start it with "npm run dev" first.`); } });

async function signIn(page, role) {
  await page.goto(`${BASE}/login`);
  await page.getByRole('radio', { name: PICK[role] }).check();
  await page.getByLabel('Email').fill(EMAIL[role]); await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('heading', { name: 'Your projects' }).waitFor({ timeout: 15000 });
  await page.locator('a[href^="/p/"]').first().click();
  await page.getByRole('tab').first().waitFor({ timeout: 15000 });
}
const tabNames = async (page) => (await page.getByRole('tab').allInnerTexts()).map((t) => t.trim());
const pause = (page) => page.waitForLoadState('networkidle').catch(() => {}).then(() => page.waitForTimeout(300));

for (const name of BROWSERS) {
  describe(`${name}`, () => {
    let browser;
    before(async () => {
      const type = lib(name); assert.ok(type, `unknown browser ${name}`);
      try { browser = await type.launch(); } catch (e) { assert.fail(`${name} is not installed. Run: npx playwright install ${name}\n${String(e.message).split('\n')[0]}`); }
    });
    after(async () => { await browser?.close(); });

    for (const role of ['investor', 'engineer', 'admin']) {
      for (const [label, ctxOpts] of [['desktop light', { viewport: { width: 1280, height: 800 }, colorScheme: 'light' }], ['phone dark', { viewport: { width: 375, height: 800 }, colorScheme: 'dark' }]]) {
        it(`${role}, ${label}: every tab opens, no errors, nothing runs off the page, text is readable`, async () => {
          const ctx = await browser.newContext(ctxOpts); const page = await ctx.newPage(); const errors = [];
          page.on('pageerror', (e) => errors.push(e.message));
          try {
            await signIn(page, role);
            const names = await tabNames(page); assert.ok(names.length >= 4, `only ${names.length} tabs`);
            const issues = [];
            for (const t of names) {
              await page.getByRole('tab', { name: t, exact: true }).click(); await pause(page);
              const o = await overflowProblems(page); if (o.length) issues.push(`[${t}] overflow: ${o.join('; ')}`);
              const c = await contrastReport(page); if (c.fail.length) issues.push(`[${t}] contrast <3:1: ${c.fail.slice(0, 3).join('; ')}`);
            }
            assert.deepEqual(errors, []); assert.deepEqual(issues, []);
          } finally { await ctx.close(); }
        });
      }
      it(`${role}: accessibility basics on every tab (names, labels, landmarks, one h1, lang)`, async () => {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }); const page = await ctx.newPage();
        try {
          await signIn(page, role); const issues = [];
          for (const t of await tabNames(page)) { await page.getByRole('tab', { name: t, exact: true }).click(); await pause(page); for (const p of await a11yProblems(page)) issues.push(`[${t}] ${p}`); }
          assert.deepEqual([...new Set(issues)], []);
        } finally { await ctx.close(); }
      });
    }
    it('the sign-in page works with the keyboard alone (Tab, type, Enter)', async () => {
      const ctx = await browser.newContext(); const page = await ctx.newPage();
      try {
        await page.goto(`${BASE}/login`);
        // "Sign in as": the role choice comes first and starts focused; arrow keys move between the roles
        assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('type')), 'radio');
        await page.keyboard.press('ArrowRight'); // Engineer -> Investor
        await page.keyboard.press('Tab');
        await page.keyboard.type(EMAIL.investor); await page.keyboard.press('Tab'); await page.keyboard.type(PASSWORD); await page.keyboard.press('Enter');
        await page.getByRole('heading', { name: 'Your projects' }).waitFor({ timeout: 15000 });
      } finally { await ctx.close(); }
    });
    it('sign-in page has a lang attribute, a title and a viewport tag', async () => {
      const ctx = await browser.newContext(); const page = await ctx.newPage();
      try {
        await page.goto(`${BASE}/login`);
        assert.ok(await page.evaluate(() => document.documentElement.lang)); assert.ok((await page.title()).length > 0);
        assert.ok(await page.locator('meta[name=viewport]').count());
      } finally { await ctx.close(); }
    });
  });
}
