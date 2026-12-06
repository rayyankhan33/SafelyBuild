// Fixed data in the shape the API returns for an investor dashboard. Wording is plain test text, so the tests
// check the fixed wording of the pages, not the server's sentences (those are covered by the Node tests).
const day = (i) => `2026-11-${String(i + 1).padStart(2, '0')}`;
export const series = {
  planned: Array.from({ length: 10 }, (_, i) => ({ date: day(i), pv: 1_000_000 * (i + 1) })),
  actual: Array.from({ length: 8 }, (_, i) => ({ date: day(i), pv: 1_000_000 * (i + 1), ac: 1_100_000 * (i + 1), ev: 900_000 * (i + 1), daily_spend: 1_100_000, productivity: i === 0 ? null : 0.9 })),
};
export const dashboard = {
  setup_complete: true,
  setup_hint: 'Setup is not finished yet. Ask your site engineer to enter the plan.',
  project: { id: 1, name: 'Test Heights Block A', location: 'Gilgit', start_date: '2026-11-01', is_demo: true },
  as_of: '2026-11-08',
  headline: {
    percent_complete: 33.4, planned_percent: 40,
    budget: { status: 'at_risk', bac: 13_400_000, spent: 8_800_000, earned_value: 7_200_000, forecast_final: 15_000_000, forecast_low: 14_000_000, forecast_high: 16_000_000, text: 'Spending is ahead of the work completed.' },
    schedule: { status: 'behind', forecast_end: '2027-02-01', planned_end: '2027-01-10', days_late: 22, text: 'The project is running late.' },
    safety: { status: 'moderate', text: 'Two issues need attention.' },
    productivity: { text: 'Crews are working at 90% of plan. Output is a little low.' },
  },
  alerts: [
    { id: 1, kind: 'budget', level: 'warning', message: 'Spending is ahead of plan.', acknowledged: false },
    { id: 2, kind: 'safety', level: 'critical', message: 'A crack was found near column C3.', acknowledged: false },
    { id: 3, kind: 'evidence', level: 'info', message: 'Camera 2 has not reported today.', acknowledged: true },
  ],
  series,
  spend_by_material: [{ material: 'Cement', cost_pkr: 600_000 }, { material: 'Steel', cost_pkr: 400_000 }],
  cost: { scope: 'total', planned: { materials: 5e6, labour: 4e6, equipment: 2e6, overheads: 2.4e6, total: 13.4e6 }, actual: { materials: 3e6, labour: 3e6, equipment: 1.5e6, overheads: 1.3e6, total: 8.8e6 } },
  safety_items: { open: [
    { id: 1, level: 'serious', title: 'Cracking in column', plain: 'A wide crack was seen.', raised_on: '2026-11-05' },
    { id: 2, level: 'attention', title: 'Rusted rebar', plain: 'Exposed bars show rust.', raised_on: '2026-11-06' },
  ], closed_count: 3, clean_days_to_close: 3 },
  recent_media: [{ id: 1, date: '2026-11-08', violations: 0 }, { id: 2, date: '2026-11-07', violations: 1 }],
  evidence: { note: 'All figures come from site cameras.', gap: false },
  lifecycle: [],
};
export const schedule = { tasks: [
  { id: 1, name: 'Footings', planned_end: '2026-11-20', percent_complete: 100 },
  { id: 2, name: 'Columns', planned_end: '2026-12-10', percent_complete: 40 },
  { id: 3, name: 'Slab', planned_end: '2027-01-05', percent_complete: 0 },
] };
export const users = {
  investor: { token: 't-inv', user: { id: 3, full_name: 'Ayesha Investor', role: 'investor' } },
  engineer: { token: 't-eng', user: { id: 2, full_name: 'Bilal Engineer', role: 'engineer' } },
  admin: { token: 't-adm', user: { id: 1, full_name: 'Sara Admin', role: 'admin' } },
};
