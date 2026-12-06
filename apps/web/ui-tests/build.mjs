// Bundles the real web components for the browser tests. Uses the app's own react-router-dom and recharts when
// they are installed; otherwise small stand-ins (generated here) are used and the run says so.
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const webDir = resolve(here, '..');
const extra = (process.env.UI_TEST_NODE_PATH ?? '').split(':').filter(Boolean);
const req = createRequire(join(webDir, 'package.json'));
export const find = (name) => { try { return req.resolve(name, { paths: [webDir, resolve(webDir, '../..'), ...extra] }); } catch { return null; } };

import { pathToFileURL } from 'node:url';
const esbPath = find('esbuild');
const esbuild = await import(esbPath ? pathToFileURL(esbPath).href : 'esbuild');
const real = { recharts: !!find('recharts'), router: !!find('react-router-dom') };
const outDir = join(here, '.build'); mkdirSync(outDir, { recursive: true });

// names the app imports from recharts, so a stand-in can export exactly those
function rechartsNames() {
  const names = new Set();
  const walk = (d) => { for (const f of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, f.name);
    if (f.isDirectory()) walk(p); else if (/\.jsx?$/.test(f.name)) {
      for (const m of readFileSync(p, 'utf8').matchAll(/import \{([^}]*)\} from 'recharts'/g)) m[1].split(',').map((s) => s.trim()).filter(Boolean).forEach((n) => names.add(n));
    } } };
  walk(join(webDir, 'src'));
  return [...names];
}
const rechartsStub = `import React from 'react';\nconst Box = ({ children }) => React.createElement('div', { 'data-standin': 'chart' }, children);\n`
  + rechartsNames().map((n) => `export const ${n} = Box;`).join('\n');
const routerStub = readFileSync(join(here, 'stubs', 'react-router-dom.jsx'), 'utf8');

const standins = {
  name: 'standins',
  setup(b) {
    if (!real.recharts) {
      b.onResolve({ filter: /^recharts$/ }, () => ({ path: 'recharts', namespace: 'standin' }));
    }
    if (!real.router) {
      b.onResolve({ filter: /^react-router-dom$/ }, () => ({ path: 'react-router-dom', namespace: 'standin' }));
    }
    b.onLoad({ filter: /^recharts$/, namespace: 'standin' }, () => ({ contents: rechartsStub, loader: 'jsx', resolveDir: webDir }));
    b.onLoad({ filter: /^react-router-dom$/, namespace: 'standin' }, () => ({ contents: routerStub, loader: 'jsx', resolveDir: webDir }));
  },
};

export async function build() {
  await esbuild.build({
    entryPoints: [join(here, 'entry.jsx')], bundle: true, outfile: join(outDir, 'bundle.js'), format: 'iife',
    jsx: 'automatic', loader: { '.js': 'jsx', '.jsx': 'jsx' }, define: { 'process.env.NODE_ENV': '"development"' },
    nodePaths: [join(webDir, 'node_modules'), join(webDir, '../../node_modules'), ...extra.map((p) => resolve(p))],
    plugins: [standins], logLevel: 'error',
  });
  return real;
}
export { webDir, outDir, existsSync };
