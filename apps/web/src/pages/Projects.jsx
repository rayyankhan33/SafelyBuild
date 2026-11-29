import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, dateText, isoToday, session } from '../api.js';
import { Badge, ErrorState, Loading, PageHead } from '../components.jsx';

const LEDE = {
  engineer: 'Open a project to manage its design, schedule and daily site log, or start a new one below.',
  investor: 'Progress, spending and site safety for the projects you follow.',
  admin: 'Every project in the organisation. Open one to manage cameras, prices and access.',
};

export default function Projects() {
  const [projects, setProjects] = useState(null);
  const [heads, setHeads] = useState({});
  const [error, setError] = useState('');
  const role = session.get().user.role;
  const [form, setForm] = useState({ name: '', location: '', start_date: isoToday() });
  const [formError, setFormError] = useState('');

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
  return (
    <>
      <PageHead title="Your projects" lede={LEDE[role]}>
        {projects.length > 0 && <span className="small muted">{projects.length} project{projects.length === 1 ? '' : 's'}</span>}
      </PageHead>
      {projects.length === 0 && (
        <div className="card state">
          <div className="icon" aria-hidden>▦</div>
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
                <div>
                  <h2>{p.name}{p.is_demo && <span className="badge s-neutral"><i>·</i>Demo</span>}</h2>
                  <div className="small muted" style={{ marginTop: 4 }}>{p.location ? `${p.location} · ` : ''}started {dateText(p.start_date)}</div>
                </div>
                {h ? (
                  <div>
                    <div className="progress-line"><span><b>{pct}%</b> complete</span><span>plan {Math.round(h.planned_percent ?? 0)}%</span></div>
                    <div className="bar" role="img" aria-label={`${pct} percent complete`}><div style={{ width: `${h.percent_complete}%` }} /></div>
                  </div>
                ) : heads[p.id] === undefined ? (
                  <div className="skeleton" style={{ height: 42 }} aria-hidden />
                ) : <div className="small muted">Setup in progress</div>}
                <div className="foot">
                  <div className="row" style={{ gap: 6 }}>
                    {h && <><Badge status={h.budget.status} /><Badge status={h.schedule.status} /></>}
                  </div>
                  <span className="open">Open project →</span>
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
            <button className="primary" style={{ alignSelf: 'end' }}>Create project</button>
          </div>
          {formError && <div className="err" role="alert" style={{ marginTop: 12 }}>{formError}</div>}
        </form>
      )}
    </>
  );
}
