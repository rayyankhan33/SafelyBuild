import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, dateText, isoToday, session } from '../api.js';
import { Badge, ErrorState, Loading, PageHead } from '../components.jsx';
import Icon from '../components/Icon.jsx';
import { useReveal } from '../motion.js';

const LEDE = {
  engineer: 'Open a project to manage its design, schedule and daily site log, or start a new one below.',
  investor: 'Progress, spending and site safety for the projects you follow.',
  admin: 'Every project in the organisation. Open one to manage cameras, prices and access.',
};
const GOOD = new Set(['on_track', 'ahead', 'under_budget', 'completed']);

function Ring({ pct }) {
  const r = 26; const c = 2 * Math.PI * r;
  return (
    <svg className="ring" width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
      <circle className="track" cx="32" cy="32" r={r} />
      <circle className="val" cx="32" cy="32" r={r} strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, Math.max(0, pct)) / 100)} transform="rotate(-90 32 32)" />
    </svg>
  );
}

export default function Projects() {
  const [projects, setProjects] = useState(null);
  const [heads, setHeads] = useState({});
  const [error, setError] = useState('');
  const role = session.get().user.role;
  const [form, setForm] = useState({ name: '', location: '', start_date: isoToday() });
  const [formError, setFormError] = useState('');
  const list = useRef(null);
  useReveal(list, [projects?.length ?? -1]);

  async function load() {
    try {
      const { projects } = await api('GET', '/projects');
      setProjects(projects);
      const entries = await Promise.all(projects.map((p) => api('GET', `/projects/${p.id}/dashboard`).then((d) => [p.id, d]).catch(() => [p.id, null])));
      setHeads(Object.fromEntries(entries));
    } catch (e) { setError(e.message); }
  }
  useEffect(() => { load(); }, []);

  async function create(e) {
    e.preventDefault(); setFormError('');
    try { await api('POST', '/projects', form); setForm({ ...form, name: '', location: '' }); load(); } catch (err) { setFormError(err.message); }
  }

  if (error) return <ErrorState message={error} />;
  if (!projects) return <Loading text="Loading projects…" />;
  const ready = projects.map((p) => heads[p.id]?.headline).filter(Boolean);
  const onTrack = ready.filter((h) => GOOD.has(h.budget.status) && GOOD.has(h.schedule.status)).length;
  const avg = ready.length ? Math.round(ready.reduce((t, h) => t + Number(h.percent_complete), 0) / ready.length) : null;

  return (
    <div ref={list}>
      <PageHead eyebrow="Workspace" title="Your projects" lede={LEDE[role]}>
        {projects.length > 0 && <span className="small muted">{projects.length} project{projects.length === 1 ? '' : 's'}</span>}
      </PageHead>
      {projects.length > 0 && (
        <div className="stat-strip">
          <div><b>{projects.length}</b><span>Projects</span></div>
          <div><b>{ready.length ? onTrack : '—'}</b><span>On budget and on schedule</span></div>
          <div><b>{ready.length ? ready.length - onTrack : '—'}</b><span>Need attention</span></div>
          <div><b>{avg === null ? '—' : `${avg}%`}</b><span>Average progress</span></div>
        </div>
      )}
      {projects.length === 0 && (
        <div className="card state">
          <div className="icon" aria-hidden><Icon name="projects" size={22} /></div>
          <h2>No projects yet</h2>
          <div>You have not been added to any projects yet.</div>
        </div>
      )}
      <div className="grid cols-2">
        {projects.map((p) => {
          const h = heads[p.id]?.headline;
          const pct = h ? Math.round(h.percent_complete) : null;
          return (
            <Link key={p.id} to={`/p/${p.id}`} className="project-link">
              <div className="card project-card">
                <div className="project-visual">
                  {h ? <><div className="pct">{pct}% <small>complete</small></div><Ring pct={h.percent_complete} /></>
                    : heads[p.id] === undefined ? <div className="skeleton" style={{ position: 'absolute', inset: 16 }} aria-hidden />
                      : <div className="pct" style={{ fontSize: 18 }}>Setup in progress</div>}
                </div>
                <div className="project-body">
                  <div>
                    <h2>{p.name}{p.is_demo && <span className="badge s-neutral"><i>·</i>Demo</span>}</h2>
                    <div className="loc"><Icon name="pin" size={14} />{p.location ? `${p.location} · ` : ''}started {dateText(p.start_date)}</div>
                  </div>
                  {h && (
                    <div>
                      <div className="progress-line"><span>Progress</span><span><b>{pct}%</b> · plan {Math.round(h.planned_percent ?? 0)}%</span></div>
                      <div className="bar" role="img" aria-label={`${pct} percent complete`}><div style={{ width: `${h.percent_complete}%` }} /></div>
                    </div>
                  )}
                </div>
                <div className="foot">
                  <div className="row" style={{ gap: 6 }}>
                    {h && <><Badge status={h.budget.status} /><Badge status={h.schedule.status} /></>}
                  </div>
                  <span className="open">Open project<Icon name="arrow" size={15} /></span>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
      {role === 'engineer' && (
        <form className="card" style={{ marginTop: 28 }} onSubmit={create}>
          <h2>Start a new project</h2>
          <p className="small muted">You will add the bill of quantities, estimate and schedule from the project page afterwards.</p>
          <div className="row">
            <label className="field">Name<input required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label className="field">Location<input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></label>
            <label className="field">Start date<input type="date" required value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></label>
            <button className="primary" style={{ alignSelf: 'end' }}><Icon name="plus" size={16} />Create project</button>
          </div>
          {formError && <div className="err" role="alert" style={{ marginTop: 12 }}>{formError}</div>}
        </form>
      )}
    </div>
  );
}
