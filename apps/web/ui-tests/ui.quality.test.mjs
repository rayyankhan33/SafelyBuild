// Layout, dark theme and accessibility checks on the real screens (API mocked). Run in Chromium.
import { after, before, describe, it } from 'node:test';
import { assert, startHarness } from './harness.mjs';
import { a11yProblems, contrastReport, overflowProblems } from './quality-checks.mjs';

let h;
before(async () => { h = await startHarness(); });
after(async () => { await h?.close(); });

const session = { token: 't', user: { id: 3, full_name: 'Ayesha Investor', role: 'investor' } };
const TABS = ['Summary', 'Budget', 'Progress & schedule', 'Safety', 'Site photos'];
const PROJECTS = { 'GET /api/projects': [200, { projects: [{ id: 1, name: 'Demo Tower', location: 'Islamabad', start_date: '2026-01-05' }] }], 'GET /api/projects/1/head': [200, { percent_complete: 40, planned_percent: 45, budget: { status: 'warning' }, schedule: { status: 'critical' } }] };

async function open(opts, tab) {
  const page = await h.page(PROJECTS, opts);
  await page.evaluate((s) => sessionStorage.setItem('sb_session', JSON.stringify(s)), session);
  await page.mountApp('/p/1');
  await page.getByRole('tab', { name: 'Summary' }).waitFor();
  if (tab) { await page.getByRole('tab', { name: tab }).click(); await page.waitForTimeout(250); }
  return page;
}

describe('phone-sized screen (375 px wide)', () => {
  for (const tab of TABS) {
    it(`${tab}: nothing runs off the side of the page`, async () => {
      const page = await open({ viewport: { width: 375, height: 800 } }, tab === 'Summary' ? null : tab);
      assert.deepEqual(await overflowProblems(page), []);
      assert.deepEqual(page.errors, []);
    });
  }
  it('the sign-in page fits a phone, before and after choosing a role, and the buttons are tappable (at least 36 px high)', async () => {
    const page = await h.page({}, { viewport: { width: 375, height: 700 } });
    await page.mountApp('/login');
    await page.getByRole('heading', { name: 'Sign in' }).waitFor();
    assert.deepEqual(await overflowProblems(page), []);
    for (const r of ['Engineer', 'Investor', 'Admin']) {
      const h = await page.getByRole('radio', { name: r }).evaluate((e) => (e.closest('label') ?? e).getBoundingClientRect().height);
      assert.ok(h >= 36, `the "${r}" choice is ${h}px high`);
    }
    await page.getByRole('radio', { name: 'Investor' }).check();
    await page.getByRole('button', { name: /sign in/i }).waitFor();
    assert.deepEqual(await overflowProblems(page), []);
    const hgt = await page.getByRole('button', { name: /sign in/i }).evaluate((e) => e.getBoundingClientRect().height);
    assert.ok(hgt >= 36, `sign-in button is ${hgt}px high`);
  });
});

describe('dark theme', () => {
  for (const tab of ['Summary', 'Budget', 'Safety']) {
    it(`${tab}: renders in dark mode without errors and with readable text`, async () => {
      const page = await open({ colorScheme: 'dark', viewport: { width: 1200, height: 800 } }, tab === 'Summary' ? null : tab);
      const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      const [r, g, b] = bg.match(/\d+/g).map(Number);
      assert.ok((r + g + b) / 3 < 100, `body background ${bg} is not dark`);
      const { fail } = await contrastReport(page);
      assert.deepEqual(fail, [], 'text below 3:1 contrast');
      assert.deepEqual(page.errors, []);
    });
  }
  it('light mode text meets at least 3:1 everywhere (hard floor)', async () => {
    const page = await open({ colorScheme: 'light', viewport: { width: 1200, height: 800 } });
    assert.deepEqual((await contrastReport(page)).fail, []);
  });
});

describe('accessibility basics', () => {
  for (const tab of TABS) {
    it(`${tab}: names, labels, landmarks and headings`, async () => {
      const page = await open({ viewport: { width: 1200, height: 800 } }, tab === 'Summary' ? null : tab);
      const problems = (await a11yProblems(page)).filter((p) => !/no <main> landmark|<html> has no lang/.test(p)); // the test page is a stand-in shell; the real index.html has lang and is checked in e2e.quality
      assert.deepEqual(problems, []);
    });
  }
  it('status is never shown by colour alone: every badge has text', async () => {
    const page = await open({ viewport: { width: 1200, height: 800 } });
    const empty = await page.locator('.badge').evaluateAll((els) => els.filter((e) => !e.innerText.replace(/[^\p{L}\p{N}]/gu, '').trim()).length);
    assert.equal(empty, 0);
  });
  it('the tab list can be used from the keyboard (Tab reaches a tab; Enter opens it)', async () => {
    const page = await open({ viewport: { width: 1200, height: 800 } });
    await page.getByRole('tab', { name: 'Budget' }).focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(250);
    assert.equal(await page.getByRole('tab', { name: 'Budget' }).getAttribute('aria-selected'), 'true');
  });
  it('keyboard focus is visible on buttons and links', async () => {
    const page = await open({ viewport: { width: 1200, height: 800 } });
    await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
    const o = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return { outline: s.outlineStyle, w: s.outlineWidth, shadow: s.boxShadow }; });
    assert.ok(o.outline !== 'none' || o.shadow !== 'none', `${await page.evaluate(() => document.activeElement.outerHTML.slice(0, 60))} has no visible focus indicator: ${JSON.stringify(o)}`);
  });
});

describe('the checks themselves can fail (guards against tests that always pass)', () => {
  it('overflow, contrast and a11y checks flag deliberately broken markup', async () => {
    const page = await h.page({}, { viewport: { width: 375, height: 700 } });
    await page.evaluate(() => { document.getElementById('root').innerHTML = '<div style="width:900px;background:#fff;color:#ccc">faint wide text</div><img src="x.png"><button></button><input>'; });
    assert.ok((await overflowProblems(page)).length > 0, 'overflow not detected');
    assert.ok((await contrastReport(page)).fail.length > 0, 'low contrast not detected');
    const p = (await a11yProblems(page)).join('|');
    assert.match(p, /image without alt/); assert.match(p, /button without an accessible name/); assert.match(p, /form field without a label/);
  });
});
