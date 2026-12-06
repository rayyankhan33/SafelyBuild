// Browser tests of the AI assistant screens (brief, chat, recovery, triage, admin run log) with the API mocked.
// The assistant itself (Gemini) is never called; these tests check what the SCREENS do with its answers.
import { after, before, describe, it } from 'node:test';
import { assert, json, startHarness } from './harness.mjs';

let h;
before(async () => { h = await startHarness(); });
after(async () => { await h?.close(); });

const run = (over = {}) => ({ id: 'r1', as_of: '2026-11-08', status: 'ok', answer: 'Work is **behind** plan.\n- Slab late\n- Spend up', ai_label: 'AI-generated: check important figures', model: 'gemini-test', tools_used: ['get_dashboard'], grounding: { grounded: true, ungrounded: [] }, ...over });
const BRIEFS = 'GET /api/projects/1/agent/briefs?limit=5';
const noErrors = (page) => assert.deepEqual(page.errors, []);

describe('answers (shared by brief, chat, recovery)', () => {
  it('shows the answer with its AI label; staff also see the tools used; investors do not', async () => {
    const page = await h.page();
    await page.mount('Answer', { run: run(), staff: true });
    let t = await page.text();
    assert.match(t, /AI-generated: check important figures/);
    assert.match(t, /gemini-test/);
    assert.match(t, /looked at: get_dashboard/);
    await page.mount('Answer', { run: run(), staff: false });
    t = await page.text();
    assert.match(t, /AI-generated/);
    assert.doesNotMatch(t, /looked at/);
    noErrors(page);
  });
  it('staff are warned when a figure is not in the data the assistant read; investors never see that warning', async () => {
    const page = await h.page();
    const bad = run({ grounding: { grounded: false, ungrounded: ['PKR 9,999'] }, status: 'withheld' });
    await page.mount('Answer', { run: bad, staff: true });
    const alert = page.getByRole('alert');
    assert.match(await alert.innerText(), /Check these figures[\s\S]*PKR 9,999[\s\S]*Investors were not shown this answer/);
    await page.mount('Answer', { run: bad, staff: false });
    assert.equal(await page.getByRole('alert').count(), 0);
  });
  it('a notice is announced (role=status); a failed run shows it as an error', async () => {
    const page = await h.page();
    await page.mount('Answer', { run: run({ notice: 'The assistant is busy', status: 'failed', answer: '' }), staff: true });
    assert.equal(await page.getByRole('status').filter({ hasText: 'The assistant is busy' }).getAttribute('class'), 'err');
  });
  it('model text is rendered as text, never as HTML (no injection)', async () => {
    const page = await h.page();
    const evil = '<img src=x onerror="window.__xss=1"> **bold** <script>window.__xss=2</script>\n- item one\n| a | b |\n|---|---|\n| 1 | 2 |';
    await page.mount('Answer', { run: run({ answer: evil }), staff: false });
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => window.__xss), undefined, 'injected script ran');
    assert.equal(await page.locator('#root img').count(), 0);
    assert.equal(await page.locator('#root script').count(), 0);
    assert.match(await page.text(), /<img src=x/);
    assert.equal(await page.locator('#root b', { hasText: 'bold' }).count(), 1);
    assert.equal(await page.locator('#root li').count(), 1);
    assert.equal(await page.locator('#root table th').count(), 2);
  });
  it('verdict badges show an icon and words', async () => {
    const page = await h.page();
    for (const [v, word] of [['plausible', 'Plausible'], ['doubtful', 'Doubtful'], ['needs_review', 'Needs a human look']]) {
      await page.mount('VerdictBadge', { verdict: v });
      const t = (await page.locator('.badge').innerText()).trim();
      assert.ok(t.endsWith(word) && t.length > word.length, `${v}: "${t}"`);
    }
  });
});

describe('daily brief card', () => {
  it('shows a loading placeholder, then the latest brief with its date', async () => {
    let release; const gate = new Promise((r) => { release = r; });
    const page = await h.page({ [BRIEFS]: async (route) => { await gate; await json(route, 200, { briefs: [run()] }); } });
    await page.mount('BriefCard', { pid: '1', staff: false });
    await page.getByRole('status', { name: 'Loading briefs' }).waitFor();
    release();
    await page.getByText('AI site brief · 8 Nov 2026').waitFor();
    assert.match(await page.text(), /Work is behind plan/);
  });
  it('no brief yet: tells staff they can press the button, tells investors only that one is written automatically', async () => {
    const page = await h.page({ [BRIEFS]: [200, { briefs: [] }] });
    await page.mount('BriefCard', { pid: '1', staff: true });
    assert.match(await page.getByText(/No brief yet/).innerText(), /press the button/);
    await page.mount('BriefCard', { pid: '1', staff: false });
    await page.getByText(/No brief yet/).waitFor();
    assert.doesNotMatch(await page.text(), /press the button/);
    assert.equal(await page.getByRole('button', { name: /Write today/ }).count(), 0);
  });
  it('staff "Write today\'s brief": button is disabled while writing, then the new brief appears', async () => {
    let posted = false;
    const page = await h.page({
      [BRIEFS]: async (route) => json(route, 200, { briefs: posted ? [run({ answer: 'Fresh brief text' })] : [] }),
      'POST /api/projects/1/agent/briefs': async (route) => { await new Promise((r) => setTimeout(r, 400)); posted = true; await json(route, 200, {}); },
    });
    await page.mount('BriefCard', { pid: '1', staff: true });
    await page.getByRole('button', { name: "Write today's brief" }).click();
    const busy = page.getByRole('button', { name: /Writing/ });
    await busy.waitFor();
    assert.equal(await busy.isDisabled(), true);
    await page.getByText('Fresh brief text').waitFor();
  });
  it('earlier briefs are tucked into a details section', async () => {
    const page = await h.page({ [BRIEFS]: [200, { briefs: [run(), run({ id: 'r0', as_of: '2026-11-07', answer: 'Older brief' })] }] });
    await page.mount('BriefCard', { pid: '1', staff: false });
    await page.getByText('Earlier briefs').click();
    await page.getByText('Older brief').waitFor();
  });
  it('a server error is shown instead of a blank card', async () => {
    const page = await h.page({ [BRIEFS]: [500, { error: { message: 'assistant unavailable' } }] });
    await page.mount('BriefCard', { pid: '1', staff: true });
    await page.getByText('assistant unavailable').waitFor();
  });
});

describe('chat', () => {
  const CHAT = 'POST /api/projects/1/agent/chat';
  it('suggested questions differ for staff and investors', async () => {
    const page = await h.page();
    await page.mount('Chat', { pid: '1', staff: false });
    assert.equal(await page.getByRole('button', { name: 'When will the building be finished?' }).count(), 1);
    assert.equal(await page.getByRole('button', { name: 'Why are we behind schedule?' }).count(), 0);
    await page.mount('Chat', { pid: '1', staff: true });
    assert.equal(await page.getByRole('button', { name: 'Why are we behind schedule?' }).count(), 1);
  });
  it('clicking a suggestion sends it; the answer appears; the next question continues the same conversation', async () => {
    const page = await h.page({ [CHAT]: [200, { conversation_id: 'c1', run: run({ answer: 'Yes, on track' }) }] });
    await page.mount('Chat', { pid: '1', staff: false });
    await page.getByRole('button', { name: 'Are we on time and on budget?' }).click();
    await page.getByText('Yes, on track').waitFor();
    assert.equal(JSON.parse(page.hits.find((x) => x.key === CHAT).body).message, 'Are we on time and on budget?');
    assert.equal(await page.getByRole('button', { name: 'Are we on time and on budget?' }).count(), 0, 'suggestions hide once the conversation starts');
    await page.getByLabel('Question for the assistant').fill('And safety?');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await page.locator('.chat-a').nth(1).waitFor();
    const second = JSON.parse(page.hits.filter((x) => x.key === CHAT)[1].body);
    assert.equal(second.conversation_id, 'c1');
  });
  it('Ask is disabled for an empty question; "New conversation" clears the thread and the conversation id', async () => {
    const page = await h.page({ [CHAT]: [200, { conversation_id: 'c1', run: run({ answer: 'Reply one' }) }] });
    await page.mount('Chat', { pid: '1', staff: true });
    assert.equal(await page.getByRole('button', { name: 'Ask', exact: true }).isDisabled(), true);
    await page.getByLabel('Question for the assistant').fill('hello');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await page.getByText('Reply one').waitFor();
    await page.getByRole('button', { name: 'New conversation' }).click();
    assert.equal(await page.getByText('Reply one').count(), 0);
    await page.getByLabel('Question for the assistant').fill('again');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await page.getByText('Reply one').waitFor();
    assert.equal(JSON.parse(page.hits.filter((x) => x.key === CHAT)[1].body).conversation_id, undefined);
  });
  it('while waiting it shows progress and blocks double sends; on an error it explains and gives the question back', async () => {
    const page = await h.page({ [CHAT]: async (route) => { await new Promise((r) => setTimeout(r, 400)); await json(route, 429, { error: { message: 'Daily assistant limit reached' } }); } });
    await page.mount('Chat', { pid: '1', staff: false });
    await page.getByLabel('Question for the assistant').fill('Is it safe?');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();
    await page.getByText('Looking at the project data…').waitFor();
    assert.equal(await page.getByRole('button', { name: 'Thinking…' }).isDisabled(), true);
    await page.getByRole('alert').filter({ hasText: 'Daily assistant limit reached' }).waitFor();
    assert.equal(await page.getByLabel('Question for the assistant').inputValue(), 'Is it safe?');
    assert.equal(await page.locator('.chat-q').count(), 0);
  });
});

describe('panel, recovery planner, triage, admin log', () => {
  it('offline demo mode is announced on the panel', async () => {
    const page = await h.page({ [BRIEFS]: [200, { briefs: [] }] });
    await page.mount('AssistantPanel', { pid: '1', role: 'engineer', status: { enabled: true, offline: true } });
    assert.match(await page.text(), /Offline demo mode/);
    await page.mount('AssistantPanel', { pid: '1', role: 'engineer', status: { enabled: true } });
    await page.getByText(/Ask about this project/).waitFor();
    assert.doesNotMatch(await page.text(), /Offline demo mode/);
  });
  it('recovery planner: runs on request, then offers "Ask again"; says it only advises', async () => {
    const page = await h.page({ 'POST /api/projects/1/agent/recovery': [200, { run: run({ answer: 'Add one crew to the slab' }) }] });
    await page.mount('RecoveryPlanner', { pid: '1' });
    assert.match(await page.text(), /only advises: nothing changes until you regenerate the schedule yourself/);
    await page.getByRole('button', { name: 'Suggest recovery options' }).click();
    await page.getByText('Add one crew to the slab').waitFor();
    await page.getByRole('button', { name: 'Ask again' }).waitFor();
  });
  it('recovery planner: a failure is shown', async () => {
    const page = await h.page({ 'POST /api/projects/1/agent/recovery': [503, { error: { message: 'model offline' } }] });
    await page.mount('RecoveryPlanner', { pid: '1' });
    await page.getByRole('button', { name: 'Suggest recovery options' }).click();
    await page.getByText('model offline').waitFor();
  });
  it('triage list: empty state, and verdict badges for checked frames (advice only)', async () => {
    let page = await h.page({ 'GET /api/projects/1/agent/triage': [200, { triage: [] }] });
    await page.mount('TriageList', { pid: '1' });
    await page.getByText('No doubtful frames have been checked yet.').waitFor();
    page = await h.page({ 'GET /api/projects/1/agent/triage': [200, { triage: [{ ...run(), id: 't1', media_id: 'abcdef123456', verdict: 'doubtful', answer: 'Frame looks covered' }] }] });
    await page.mount('TriageList', { pid: '1' });
    await page.locator('.badge', { hasText: 'Doubtful' }).waitFor();
    assert.match(await page.text(), /Frame looks covered/);
    assert.match(await page.text(), /verdict is advice: stored measurements are never changed/);
  });
  it('admin run log: daily totals and the run table, with the empty state', async () => {
    const data = { daily_limit: 50, totals: [{ date: '2026-11-08', runs: 3, failed: 1, withheld: 0, input_tokens: 100, output_tokens: 50 }], runs: [{ id: 1, created_at: '2026-11-08T10:00:00Z', job: 'chat', audience: 'investor', status: 'ok', verdict: null, tools_used: ['get_dashboard'], input_tokens: 10, output_tokens: 5, key_index: 0 }] };
    let page = await h.page({ 'GET /api/projects/1/agent/runs': [200, data] });
    await page.mount('AiActivity', { pid: '1' });
    await page.getByText('Limit: 50 runs per project per day').waitFor();
    assert.match(await page.locator('tbody tr').first().innerText(), /8 Nov 2026\s+3\s+1\s+0/);
    assert.match(await page.text(), /Chat\s+investor\s+ok/);
    page = await h.page({ 'GET /api/projects/1/agent/runs': [200, { ...data, totals: [], runs: [] }] });
    await page.mount('AiActivity', { pid: '1' });
    await page.getByText('No assistant runs yet.').waitFor();
  });
  it('the assistant tab appears in the app only when the server says it is enabled', async () => {
    const session = { token: 't', user: { id: 3, full_name: 'Ayesha Investor', role: 'investor' } };
    for (const [enabled, expected] of [[false, 0], [true, 1]]) {
      const page = await h.page({ 'GET /api/projects/1/agent/status': [200, { enabled }], 'GET /api/projects/1/agent/briefs?limit=5': [200, { briefs: [] }] });
      await page.evaluate((s) => sessionStorage.setItem('sb_session', JSON.stringify(s)), session);
      await page.mountApp('/p/1');
      await page.getByRole('tab', { name: 'Summary' }).waitFor();
      await page.waitForTimeout(250);
      assert.equal(await page.getByRole('tab', { name: 'AI assistant' }).count(), expected, `enabled=${enabled}`);
    }
  });
});
