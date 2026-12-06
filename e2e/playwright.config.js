// End-to-end browser tests (Playwright) of the three workspaces: investor, engineer, administrator.
// They run against a running SafelyBuild stack that holds the seeded demo project:
//   npm run dev                                   -> E2E_BASE_URL defaults to http://localhost:5173
//   Docker (docs/docker.md), after the demo seed  -> E2E_BASE_URL=http://localhost:8080 npm run test:e2e
// See docs/test-plan.md (TC-E2E-*).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  testDir: './specs',
  globalSetup: './global-setup.js',
  // the specs share one database: run them one at a time so counts and notifications are stable
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { outputFolder: path.join(here, 'report'), open: 'never' }], ['json', { outputFile: path.join(here, 'report', 'results.json') }]],
  outputDir: path.join(here, 'test-output'),
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
