// Real-photo evaluation project (additive: it never touches the synthetic demo project).
//
// Our own hand-held site photos (Gilgit pilot site) are replayed through the SAME ingest -> analysis -> roll-up
// code that camera frames use, as if a fixed camera had taken them on consecutive days. The project is NOT a
// real project and the photos are NOT CCTV footage: it exists to show, on screen, what the current vision
// backends do with real photographs and where they fall short. Nothing is typed in: every figure shown in the
// app is measured back from the photos, and this script prints the labelled stage next to what the system measured.
//
//   node apps/api/src/db/seed-real-photos.js [photos-folder]
//
// Run AFTER `npm run db:seed` (it needs the demo organisation and users) and with the app's database and the
// inference service running. `npm run db:seed` (reset) removes this project; run this script again afterwards.
import fs from 'node:fs';
import path from 'node:path';
import { pool } from './pool.js';
import { addDays, today } from '../domain/dates.js';
import { stageLabel } from '../domain/stages.js';
import { createCamera, ingestFrame } from '../services/ingest.js';
import { rebuild } from '../services/rollup.js';
import { recompute } from '../services/forecast.js';
import { createEstimate, createProject, generateProjectSchedule, getSchedule, setCostRates, setSiteStatus } from '../services/projects.js';
import { DEMO_COST_RATES } from './seed.js';

const NAME = 'Gilgit pilot site - real photos (evaluation)';
const DIR = process.argv[2] ?? process.env.REAL_PHOTOS_DIR ?? 'E:/Downloads/SafelyBuild_photos';

// element label, type, qty, length, width, height, thickness, fc, then the photos in the order they were "taken".
// Each entry is [photo id, what our reviewed labels (v9) say it shows].
const PLAN = [
  { label: 'Footings F1 (isolated)', type: 'footing', qty: 6, dims: [1.8, 1.8, 0.6, null, 25], shots: [
    ['A-014', 'excavation'], ['A-037', 'excavation'], ['B-009', 'rebar'], ['B-056', 'rebar'], ['A-107', 'poured'], ['A-162', 'poured'] ] },
  { label: 'Columns C1 (ground storey)', type: 'column', qty: 8, dims: [0.4, 0.4, 3.2, null, 30], shots: [
    ['A-088', 'formwork'], ['B-016', 'formwork'], ['B-036', 'formwork'], ['B-005', 'poured (one frame only)'] ] },
  { label: 'Ground floor slab S0', type: 'slab', qty: 1, dims: [30, 20, null, 0.15, 25], shots: [
    ['A-011', 'rebar mesh'], ['A-016', 'rebar mesh'], ['A-021', 'rebar mesh'], ['A-067', 'poured'], ['A-150', 'poured'], ['A-158', 'poured'] ] },
  { label: 'Boundary wall', type: 'masonry_wall', qty: 1, dims: [300, 3.0, null, 0.23, null], shots: [
    ['B-003', 'concrete boundary wall, built'], ['B-010', 'concrete boundary wall, built'], ['B-011', 'concrete boundary wall, built'] ] },
];
// Inspection camera: real defect photos and finished-wall photos with no defect (labels v9).
const INSPECT = [
  ['B-255', 'rust spots on concrete'], ['A-047', 'finished wall, no defect'], ['A-110', 'wall, no defect'], ['A-056', 'plastered wall, no defect'],
  ['A-001', 'honeycomb (label)'], ['B-035', 'wall staining'], ['B-292', 'wall-base staining'], ['B-021', 'crack in SOIL, not concrete'],
];

const fileFor = (id) => ['.jpeg', '.jpg', '.png'].map((e) => path.join(DIR, id + e)).find((p) => fs.existsSync(p));
const flat = (a, type) => Object.entries(a ?? {}).map(([k, v]) => {
  if (v?.status !== 'succeeded') return `${k}:${v?.status ?? '?'}${v?.reason ? ` (${v.reason})` : ''}`;
  if (v.stage == null) return `${k}:ok`;
  if (type === 'masonry_wall') return `measured ${Math.round((v.fraction ?? v.stage / 100) * 100)}% built`;
  return `measured "${stageLabel(type, v.stage)}"${v.fraction != null ? ` ${Math.round(v.fraction * 100)}% covered` : ''}`;
}).join(' ');

async function main() {
  const org = (await pool.query("SELECT id FROM organizations WHERE name = 'Demo Developments'")).rows[0];
  if (!org) throw new Error('Run `npm run db:seed` first (the demo organisation and users are needed).');
  if ((await pool.query('SELECT 1 FROM projects WHERE name = $1', [NAME])).rowCount) { console.log('The real-photo project already exists. Run `npm run db:seed -- --reset` then this script to rebuild it.'); return; }
  const users = Object.fromEntries((await pool.query('SELECT * FROM users WHERE org_id = $1', [org.id])).rows.map((u) => [u.role, u]));
  const missing = PLAN.flatMap((e) => e.shots).concat(INSPECT).map(([id]) => id).filter((id) => !fileFor(id));
  if (missing.length) throw new Error(`Photos not found in ${DIR}: ${missing.join(', ')}. Pass the folder: node apps/api/src/db/seed-real-photos.js "E:/Downloads/SafelyBuild_photos"`);

  const start = addDays(today(), -30);
  const created = await createProject(pool, users.engineer, {
    name: NAME, location: 'Gilgit (pilot site photos)', start_date: start,
    description: 'EVALUATION PROJECT, not a real project. Our own hand-held site photos replayed through the ingest pipeline as if a fixed camera had taken them. Shows what the current vision backends do with real photographs, including where they are wrong. Not CCTV footage. Camera screening is switched off because the photos are not from one fixed camera; with it on, the system correctly flags almost every photo as redirected.' });
  await pool.query('INSERT INTO project_members (project_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [created.id, users.investor.id]);
  for (const e of PLAN) {
    const [l, w, h, t, fc] = e.dims;
    await pool.query(
      `INSERT INTO design_elements (project_id, label, element_type, quantity, length_m, width_m, height_m, thickness_m, concrete_fc_mpa)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [created.id, e.label, e.type, e.qty, l, e.type === 'masonry_wall' ? null : w, e.type === 'masonry_wall' ? w : h, t, fc]);
  }
  await createEstimate(pool, created, users.engineer.id, { contingency_pct: 5, activate: true });
  await setCostRates(pool, created, users.engineer, DEMO_COST_RATES);
  const project = (await pool.query('SELECT * FROM projects WHERE id = $1', [created.id])).rows[0];
  await generateProjectSchedule(pool, project, {});
  const p = (await pool.query('SELECT * FROM projects WHERE id = $1', [project.id])).rows[0];
  const elements = (await pool.query('SELECT id, label FROM design_elements WHERE project_id = $1', [p.id])).rows;
  const camRow = async (c) => (await pool.query('SELECT * FROM cameras WHERE id = $1', [c.id])).rows[0];

  const at = (d, hour, minute = 0) => new Date(`${d}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00Z`);
  const rows = [];
  let dayNo = 1;
  for (const e of PLAN) {
    const el = elements.find((x) => x.label === e.label);
    const cam = await camRow((await createCamera(pool, p, users.admin, { name: `Zone camera - ${e.label}`, kind: 'zone', element_id: el.id, expected_frames_per_day: 2, detect_defects: false, check_tamper: false })).camera);
    // two photos per day, pairs on consecutive days (the roll-up needs 2 frames in 3 days to accept a stage)
    for (let i = 0; i < e.shots.length; i++) {
      const [id, shows] = e.shots[i];
      const date = addDays(start, 2 + Math.floor(i / 2) * 2 + (i % 2 === 1 ? 1 : 0) + (e.type === 'masonry_wall' ? 8 : 0));
      const r = await ingestFrame(pool, cam, { buffer: fs.readFileSync(fileFor(id)), capturedAt: at(date, 5 + (i % 2) * 5, 10), backfill: true });
      rows.push([e.label, id, shows, flat(r.analysis, e.type), r.health?.flags?.join(',') ?? '']);
    }
  }
  const gate = await camRow((await createCamera(pool, p, users.admin, { name: 'Inspection camera (site gate)', kind: 'overview', expected_frames_per_day: 1, check_tamper: false })).camera);
  for (let i = 0; i < INSPECT.length; i++) {
    const [id, shows] = INSPECT[i];
    const r = await ingestFrame(pool, gate, { buffer: fs.readFileSync(fileFor(id)), capturedAt: at(addDays(start, 3 + i), 7, 30), backfill: true });
    const d = r.analysis.defects;
    rows.push(['Inspection camera', id, shows, d?.status === 'succeeded' ? `defect check (backend in use): ${d.findings} finding(s), ${d.violations} above the alarm line` : flat(r.analysis), r.health?.flags?.join(',') ?? '']);
  }
  await setSiteStatus(pool, p, users.engineer, addDays(today(), -1), { crews: 1, equipment: [{ type: 'Concrete mixer', count: 1 }] }).catch(() => {});
  await rebuild(pool, p);
  const result = await recompute(pool, p, today());
  const measured = (await getSchedule(pool, p.id)).map((t) => `    ${t.name.padEnd(46)} measured ${Number(t.percent_complete).toFixed(1).padStart(5)} %`);
  console.log('\nWhat the system measured from each real photo (camera | photo | what our labels say | what the system reported):');
  for (const r of rows) console.log(` ${r[0].padEnd(28)} ${r[1].padEnd(6)} ${r[2].padEnd(34)} ${r[3]}${r[4] ? `  health:${r[4]}` : ''}`);
  console.log('\nProgress measured per task:'); measured.forEach((m) => console.log(m));
  console.log('\nStatus:', JSON.stringify({ budget: result.metrics.budget.status, schedule: result.metrics.schedule.status, safety: result.safety.status }));
  console.log(`\nCreated "${NAME}". Open it as the engineer or investor.`);
}

try { await main(); } finally { await pool.end(); }
