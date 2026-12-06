// TC-E2E-EVD: the camera path and evidence integrity, end to end through the deployed stack
// (FR-09, FR-10, FR-11, FR-12, FR-24, NFR-02). Automates test-plan section 4, step 5 (tamper demo)
// and docs/demo-accounts.md "Trying the camera path yourself".
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { apiToken, demoProjectId, openDemoProject, openTab, signIn } from '../helpers.js';

const SAMPLE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../services/inference/samples/Rusted Rebar 2.jpg');

const frame = (buffer, capturedAt) => ({
  multipart: {
    captured_at: capturedAt.toISOString(),
    image: { name: 'frame.jpg', mimeType: 'image/jpeg', buffer },
  },
});

test.describe.configure({ mode: 'serial' });

let cameraName;
let cameraKey;

test('the administrator installs a camera and its key is shown once', async ({ page }) => {
  cameraName = `E2E overview ${Date.now()}`;
  await openDemoProject(page, 'admin');
  await openTab(page, 'Cameras');
  const form = page.locator('form', { has: page.getByRole('heading', { name: 'Install a camera' }) });
  await form.getByLabel('Name').fill(cameraName);
  await form.getByLabel('Type').selectOption('overview');
  await form.getByRole('button', { name: 'Create camera' }).click();
  const shown = form.locator('.alert code');
  await expect(shown).toBeVisible();
  cameraKey = (await shown.innerText()).trim();
  expect(cameraKey.length).toBeGreaterThan(20);

  // after a reload the key is gone: it is stored only as a hash
  await page.reload();
  await openTab(page, 'Cameras');
  await expect(page.getByText(cameraKey)).toHaveCount(0);
  await expect(page.locator('tbody tr', { hasText: cameraName })).toBeVisible();
});

test('a frame from the camera is accepted once; replays, stale clocks, wrong keys and people are refused', async ({ request }) => {
  test.skip(!cameraKey, 'needs the camera from the previous test');
  // unique bytes so a re-run of the suite does not hit the duplicate check on the first post
  const bytes = Buffer.concat([fs.readFileSync(SAMPLE), Buffer.from(`e2e-${Date.now()}`)]);
  const now = new Date();

  const ok = await request.post('/api/ingest/frame', { headers: { 'x-camera-key': cameraKey }, ...frame(bytes, now) });
  expect(ok.status(), await ok.text()).toBe(201);

  const replay = await request.post('/api/ingest/frame', { headers: { 'x-camera-key': cameraKey }, ...frame(bytes, now) });
  expect(replay.status(), 'same bytes twice').toBe(409);

  const stale = await request.post('/api/ingest/frame', { headers: { 'x-camera-key': cameraKey }, ...frame(Buffer.concat([bytes, Buffer.from('x')]), new Date(Date.now() - 3 * 86_400_000)) });
  expect(stale.status(), 'camera clock three days behind').toBe(422);

  const wrongKey = await request.post('/api/ingest/frame', { headers: { 'x-camera-key': 'not-a-real-key' }, ...frame(bytes, now) });
  expect(wrongKey.status(), 'unknown key').toBe(401);

  const engineer = await apiToken(request, 'engineer');
  const asPerson = await request.post('/api/ingest/frame', { headers: { authorization: `Bearer ${engineer}` }, ...frame(bytes, now) });
  expect(asPerson.status(), 'a user session cannot submit evidence').toBe(401);
});

test('no person can type progress, spend, photos or hazards: those routes do not exist', async ({ request }) => {
  for (const who of ['engineer', 'admin']) {
    const token = await apiToken(request, who);
    const pid = await demoProjectId(request, token);
    const auth = { headers: { authorization: `Bearer ${token}` } };
    const today = new Date().toISOString().slice(0, 10);
    const attempts = [
      request.put(`/api/projects/${pid}/logs/${today}`, { ...auth, data: { progress: 50 } }),
      request.post(`/api/projects/${pid}/hazards`, { ...auth, data: { title: 'typed hazard' } }),
      request.post(`/api/projects/${pid}/photos`, { ...auth, data: {} }),
      request.post(`/api/projects/${pid}/progress`, { ...auth, data: { percent: 90 } }),
    ];
    for (const res of await Promise.all(attempts)) expect(res.status(), `${who} ${res.url()}`).toBe(404);
  }
});

test('the engineer sees the new camera and its frame in the Evidence tab', async ({ page }) => {
  test.skip(!cameraName, 'needs the camera from the first test');
  await openDemoProject(page, 'engineer');
  await openTab(page, 'Evidence');
  const cams = page.locator('.card', { has: page.getByRole('heading', { name: 'Cameras' }) });
  const row = cams.locator('tbody tr', { hasText: cameraName });
  await expect(row).toBeVisible();
  await expect(row.locator('td.num')).toHaveText('1');
  const frames = page.locator('.card', { has: page.getByRole('heading', { name: 'Latest frames and what was measured' }) });
  await expect(frames.locator('tbody tr', { hasText: cameraName }).first()).toBeVisible();
});

test('the investor cannot reach administration or engineering endpoints', async ({ page, request }) => {
  const token = await apiToken(request, 'investor');
  const pid = await demoProjectId(request, token);
  const auth = { headers: { authorization: `Bearer ${token}` } };
  for (const url of [`/api/projects/${pid}/audit`, `/api/projects/${pid}/members`, `/api/projects/${pid}/cameras`, '/api/price-book', '/api/users']) {
    const res = await request.get(url, auth);
    expect([403, 404], `${url} -> ${res.status()}`).toContain(res.status());
  }
  await signIn(page, 'investor');
  await page.goto('/users');
  await expect(page.getByRole('link', { name: 'Accounts' })).toHaveCount(0);
});
