// Fails fast, with a clear message, when the stack is not running or has no demo data.
import { request } from '@playwright/test';
import { PASSWORD, USERS } from './helpers.js';

export default async function globalSetup(config) {
  const baseURL = config.projects[0].use.baseURL;
  const ctx = await request.newContext({ baseURL });
  try {
    let health;
    try {
      health = await ctx.get('/api/health', { timeout: 10_000 });
    } catch (e) {
      throw new Error(`SafelyBuild is not reachable at ${baseURL} (${e.message}). Start it with "npm run dev" or Docker (docs/docker.md), or set E2E_BASE_URL.`);
    }
    const body = await health.json();
    if (!body.database || !body.inference?.ok) throw new Error(`Stack at ${baseURL} is not healthy: ${JSON.stringify(body).slice(0, 300)}`);
    const login = await ctx.post('/api/auth/login', { data: { email: USERS.investor.email, password: PASSWORD } });
    if (login.status() !== 200) throw new Error(`Demo accounts missing at ${baseURL}: build the demo data first ("npm run db:seed", or the Docker seed in docs/docker.md).`);
  } finally {
    await ctx.dispose();
  }
}
