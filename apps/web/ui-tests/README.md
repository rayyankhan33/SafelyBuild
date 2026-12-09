# Web UI tests (FYP-1)

Browser tests for the React app. The real components are bundled with esbuild and driven in a real Chromium
with Playwright. The API is replaced by recorded JSON answers, so no database or server is needed.

## Run

```
npm install -D playwright -w apps/web      # once
npx playwright install chromium            # once, downloads the browser
npm run test:ui                            # from the repo root (about 10 seconds)
```

The run prints a line `stand-ins: recharts=REAL|stub, react-router-dom=REAL|stub`. On a normal checkout both are
real. (A stand-in is generated only when the package is not installed, e.g. on a machine without `npm install`.)

## What is covered (first round, 37 tests; the current total is in docs/test-plan.md)

| Group | Tests | Requirement |
|---|---|---|
| Status badges: icon and words for every status | 2 | NFR-07 |
| Alerts: roles, levels, Acknowledge only for staff | 4 | FR-28, FR-03 |
| Charts: table view for all four charts | 5 | NFR-07 |
| Photo grid: empty, authenticated load, failed load | 3 | FR-29 |
| Investor pages: figures, links, plain language, no controls | 11 | FR-29, FR-24, NFR-02 |
| Sign-in, route guard, role tabs, sign out, errors | 12 | FR-01, FR-02, FR-43 |

## What it does not cover

- It is not end-to-end: the API is mocked, so server behaviour is covered by the Node tests, not here.
- Engineer and administrator workspaces are not tested yet (only that an investor never sees their tabs, and who sees
  "Accounts" and "Start a new project").
- Chromium only; no visual or layout checks; no accessibility audit beyond roles, labels and icon+text status.

## Known issue found by these tests

After a 401 (expired token) the session is cleared, but `Projects.jsx` and `ProjectPage.jsx` still call
`session.get().user.role` while rendering, so the page throws `Cannot read properties of null (reading 'user')` for a
moment before it navigates to `/login`. The test "an expired token (401) clears the session" lists it as known.
Fix: use `session.get()?.user?.role`; then delete the `allowedErrors.push` line in that test.

## End-to-end smoke test (`e2e.smoke.mjs`)

Runs against the real app and the seeded demo project. In one terminal run `npm run dev`; when it prints the web
address, in another run `npm run test:e2e`. For each demo role it signs in through the form, opens the demo project,
checks the exact tab list, opens every tab (fails on a page error, a 5xx response or an error panel), checks the
refusals that belong to other roles, and signs out. It needs the demo accounts from `docs/demo-accounts.md`
(set `DEMO_PASSWORD` if you changed it). About 40 checks.

## Workflow tests (`e2e.flows.mjs`)

Real app again, administrator and engineer workflows: create and delete an account (duplicate refused, no Delete on
your own row), add and remove project access, price book save/persist/refuse negative, install a camera (key shown
once, disable/enable, zone camera needs an element), notification bell, engineer's Design tab, locked rates (409),
crews-and-equipment has no progress/material/hazard fields, what-if pace slider, test-footage control, and the
administrator-only actions an engineer is refused. It changes the demo database (one account created and deleted, the
price restored, one camera left behind); run `npm run db:seed` to reset. Run:
`node --test ui-tests/e2e.flows.mjs` from `apps/web` while `npm run dev` is running.

## Added in the second round

| File | Tests | Runs against | Run in |
|---|---|---|---|
| `ui.assistant.test.mjs` | 20 | mocked API | any machine, no app needed |
| `ui.quality.test.mjs` | 19 | mocked API | any machine, no app needed |
| `e2e.forms.mjs` | 15 | real app, **changes data** (one new project per run) | after `npm run dev` |
| `e2e.quality.mjs` | 3 roles x 3 checks + 2, per browser | real app, read-only | after `npm run dev` |

`ui.quality` and `e2e.quality` check: no horizontal overflow at 375 px, dark theme (text contrast floor 3:1), accessible names and labels,
landmarks, one `h1`, `lang`, keyboard sign-in. This is a mechanical accessibility screen, **not** a full WCAG audit (no screen reader, no axe).
Other browsers: `npx playwright install firefox webkit`, then `E2E_BROWSERS=chromium,firefox,webkit node --test --test-concurrency=1 ui-tests/e2e.quality.mjs`.
The AI assistant tests check the screens only; Gemini is never called.
