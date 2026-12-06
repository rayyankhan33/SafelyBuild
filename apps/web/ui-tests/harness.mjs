// Shared test harness for the mocked-API browser tests: bundle, serve, launch, route /api.
import http from 'node:http';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build, find, outDir, webDir } from './build.mjs';
import { dashboard, schedule } from './fixtures.mjs';

export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
export const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

export async function startHarness(browserName = 'chromium') {
  const real = await build();
  const server = http.createServer((req, res) => {
    if (req.url === '/bundle.js') { res.setHeader('content-type', 'text/javascript'); return res.end(readFileSync(join(outDir, 'bundle.js'))); }
    if (req.url === '/styles.css') { res.setHeader('content-type', 'text/css'); return res.end(readFileSync(join(webDir, 'src/styles.css'))); }
    res.setHeader('content-type', 'text/html');
    res.end('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>SafelyBuild</title><link rel="stylesheet" href="/styles.css"></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const pwPath = find('playwright');
  const pw = await import(pwPath ? pathToFileURL(pwPath).href : 'playwright');
  const browser = await (pw.chromium ?? pw.default.chromium).launch();
  return {
    real, base, browser,
    async close() { await browser.close(); server.close(); },
    /** a page with /api answered from `table` ("METHOD /api/path": [status, body] | fn(route)); unknown calls are 404. */
    async page(table = {}, opts = {}) {
      const ctx = await browser.newContext(opts);
      const page = await ctx.newPage();
      page.errors = []; page.hits = [];
      page.on('pageerror', (e) => page.errors.push(e.message));
      const all = {
        'GET /api/projects/1/dashboard': [200, dashboard], 'GET /api/projects/1/schedule': [200, schedule],
        'GET /api/projects/1/agent/status': [200, { enabled: false }], 'GET /api/notifications?limit=20': [200, { notifications: [], unread: 0 }],
        ...table,
      };
      await page.route('**/api/**', async (route) => {
        const u = new URL(route.request().url()); const key = `${route.request().method()} ${u.pathname}${u.search}`;
        page.hits.push({ key, body: route.request().postData() });
        const hit = all[key] ?? all[key.split('?')[0]];
        if (typeof hit === 'function') return hit(route);
        if (hit) return json(route, hit[0], hit[1]);
        return json(route, 404, { error: { message: `unmocked ${key}` } });
      });
      await page.goto(base);
      page.mount = (name, props = {}, fns = []) => page.evaluate(([n, p, f]) => window.SB.mount(n, p, f), [name, props, fns]);
      page.mountApp = (path) => page.evaluate((p) => window.SB.mountApp(p), path);
      page.text = () => page.locator('#root').innerText();
      return page;
    },
  };
}
export { assert };
