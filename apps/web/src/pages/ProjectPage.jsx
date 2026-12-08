// One project, three different workspaces. Each role gets its own sections and pages; nothing is shared except
// the project header. See docs/design.md section 10 for what each role may do.
// The sections are tabs (one page, no reload) listed in the sidebar, grouped so it is clear where each kind of
// information lives. Outside the app shell (e.g. in tests) the same tab list is drawn above the content.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useParams } from 'react-router-dom';
import { api, dateText, session } from '../api.js';
import { Alerts, Badge, ErrorState, Loading, PageHead } from '../components.jsx';
import Icon from '../components/Icon.jsx';
import { useShell } from '../shell.js';
import { useReveal } from '../motion.js';
import InvSummary from './investor/Summary.jsx';
import InvBudget from './investor/Budget.jsx';
import InvProgress from './investor/Progress.jsx';
import InvSafety from './investor/Safety.jsx';
import InvPhotos from './investor/Photos.jsx';
import Overview from './engineer/Overview.jsx';
import Design from './engineer/Design.jsx';
import Schedule from './engineer/Schedule.jsx';
import SiteStatus from './engineer/SiteStatus.jsx';
import Evidence from './engineer/Evidence.jsx';
import Risk from './engineer/Risk.jsx';
import TestFootage from './engineer/TestFootage.jsx';
import AdminSummary from './admin/Summary.jsx';
import Cameras from './admin/Cameras.jsx';
import PriceBook from './admin/PriceBook.jsx';
import Access from './admin/Access.jsx';
import Audit from './admin/Audit.jsx';
import { AiActivity, AssistantPanel, useAgentStatus } from '../components/Assistant.jsx';

// [key, label, icon, group]. Order is the reading order of the tabs.
const TABS = {
  investor: [['summary', 'Summary', 'summary', 'Overview'], ['budget', 'Budget', 'budget', 'Report'], ['progress', 'Progress & schedule', 'progress', 'Report'],
    ['safety', 'Safety', 'safety', 'Report'], ['photos', 'Site photos', 'photos', 'Report']],
  engineer: [['overview', 'Overview', 'summary', 'Monitor'], ['design', 'Design & estimate', 'design', 'Plan'], ['schedule', 'Schedule', 'schedule', 'Plan'],
    ['site', 'Crews & equipment', 'crew', 'Site'], ['evidence', 'Evidence', 'evidence', 'Site'], ['risk', 'Risk & safety', 'risk', 'Quality & safety'], ['testing', 'Test footage', 'testing', 'Quality & safety']],
  admin: [['summary', 'Summary', 'summary', 'Overview'], ['cameras', 'Cameras', 'cameras', 'Manage'], ['prices', 'Price book', 'prices', 'Manage'],
    ['access', 'Access', 'access', 'Manage'], ['audit', 'Audit log', 'audit', 'Records']],
};
const HEAD = { investor: 'Investor report', engineer: 'Engineering workspace', admin: 'Administration' };

function SectionNav({ tabs, tab, setTab, project, inSidebar }) {
  const groups = [];
  for (const t of tabs) { const g = groups.at(-1); if (g && g.name === t[3]) g.items.push(t); else groups.push({ name: t[3], items: [t] }); }
  return (
    <nav className={inSidebar ? 'proj-nav' : 'proj-nav inline'} aria-label="Project sections">
      {inSidebar && (
        <div className="proj-nav-head">
          <div className="side-label">Project</div>
          <div className="proj-nav-name">{project.name}</div>
          {project.location && <div className="proj-nav-meta"><Icon name="pin" size={13} />{project.location}</div>}
        </div>
      )}
      <div role="tablist" aria-orientation={inSidebar ? 'vertical' : 'horizontal'} className="tabs">
        {groups.map((g) => (
          <div key={g.name} className="tab-group" role="presentation">
            <div className="tab-group-label" aria-hidden>{g.name}</div>
            {g.items.map(([k, label, icon]) => (
              <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
                <Icon name={icon} /><span>{label}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
    </nav>
  );
}

export default function ProjectPage() {
  const { id } = useParams();
  const role = session.get().user.role;
  const shell = useShell();
  const agent = useAgentStatus(id);
  // the AI tabs appear only when the assistant is switched on (AGENT_ENABLED=1 on the API)
  const tabs = agent?.enabled ? [...TABS[role], role === 'admin' ? ['ai', 'AI activity', 'ai', 'Records'] : ['assistant', 'AI assistant', 'ai', 'Ask AI']] : TABS[role];
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTabState] = useState(TABS[role][0][0]);
  const section = useRef(null);
  useReveal(section, [tab, !!data]);

  const setTab = (k) => { setTabState(k); if (typeof window !== 'undefined' && window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'smooth' }); };

  const reload = useCallback(async () => {
    try { setData(await api('GET', `/projects/${id}/dashboard`)); setError(''); } catch (e) { setError(e.message); }
  }, [id]);
  useEffect(() => { reload(); }, [reload]);

  const crumbs = (current) => (
    <nav className="crumbs" aria-label="Breadcrumb">
      <Link to="/">All projects</Link>
      {current && <><Icon name="chevron" size={14} /><span>{current}</span></>}
      {current && <><Icon name="chevron" size={14} /><span aria-current="page">{tabs.find((t) => t[0] === tab)?.[1]}</span></>}
    </nav>
  );
  if (error) return <>{crumbs()}<ErrorState message={error}><button onClick={reload}>Try again</button></ErrorState></>;
  if (!data) return <>{crumbs()}<Loading text="Loading project…" /></>;

  const p = data.project;
  const label = tabs.find((t) => t[0] === tab)?.[1];
  const navEl = <SectionNav tabs={tabs} tab={tab} setTab={setTab} project={p} inSidebar={!!shell?.slot} />;
  const nav = shell?.slot ? createPortal(navEl, shell.slot) : navEl;
  const isEngineer = role === 'engineer';
  const demo = p.is_demo && (
    <div className="note demo" style={{ marginBottom: 16 }}><div><b>Demo project.</b> {role === 'investor'
      ? 'The camera frames behind these figures are synthetic drawings made for demonstration.'
      : 'Camera frames are synthetic drawings generated for demonstration, processed by the same pipeline as real frames.'}</div></div>
  );

  return (
    <>
      {crumbs(p.name)}
      {demo}
      <PageHead eyebrow={<>{HEAD[role]}<span className="eyebrow-sep" aria-hidden>/</span><span className="eyebrow-now">{label}</span></>} title={p.name}
        meta={[p.location, `started ${dateText(p.start_date)}`, `${role === 'investor' ? 'updated' : 'status as of'} ${dateText(data.as_of)}`]}>
        {isEngineer && data.setup_complete && (
          <><Badge status={data.headline.budget.status} /><Badge status={data.headline.schedule.status} /><Badge status={data.headline.safety.status} /></>
        )}
      </PageHead>
      {isEngineer && data.alerts.some((a) => a.level !== 'info') && (
        <div style={{ marginBottom: 16 }}><Alerts alerts={data.alerts} onAck={async (aid) => { await api('POST', `/projects/${id}/alerts/${aid}/ack`); reload(); }} /></div>
      )}
      {nav}
      <div className="section" ref={section} key={tab}>
        {role === 'investor' && (
          <>
            {tab === 'summary' && <InvSummary data={data} go={setTab} pid={id} agent={agent} />}
            {tab === 'assistant' && <AssistantPanel pid={id} role={role} status={agent} />}
            {tab === 'budget' && <InvBudget data={data} />}
            {tab === 'progress' && <InvProgress data={data} pid={id} />}
            {tab === 'safety' && <InvSafety data={data} />}
            {tab === 'photos' && <InvPhotos data={data} />}
          </>
        )}
        {isEngineer && (
          <>
            {tab === 'overview' && <Overview data={data} />}
            {tab === 'design' && <Design pid={id} data={data} reload={reload} />}
            {tab === 'schedule' && <Schedule pid={id} data={data} reload={reload} agent={agent} />}
            {tab === 'site' && <SiteStatus pid={id} reload={reload} />}
            {tab === 'evidence' && <Evidence pid={id} data={data} agent={agent} />}
            {tab === 'assistant' && <AssistantPanel pid={id} role={role} status={agent} />}
            {tab === 'risk' && <Risk data={data} />}
            {tab === 'testing' && <TestFootage pid={id} />}
          </>
        )}
        {role === 'admin' && (
          <>
            {tab === 'summary' && <AdminSummary data={data} go={setTab} />}
            {tab === 'cameras' && <Cameras data={data} pid={id} reload={reload} />}
            {tab === 'prices' && <PriceBook />}
            {tab === 'access' && <Access pid={id} />}
            {tab === 'audit' && <Audit pid={id} />}
            {tab === 'ai' && <AiActivity pid={id} />}
          </>
        )}
      </div>
    </>
  );
}
