// Investor summary: the four numbers that matter and anything that needs attention. Detail is on the other pages.
import { Alerts, Badge, Kpi } from '../../components.jsx';
import { dateText, pkr } from '../../api.js';
import Icon from '../../components/Icon.jsx';
import { Footnote, NotReady } from './Shared.jsx';
import { BriefCard } from '../../components/Assistant.jsx';

/** A large link-style button to another section of the project ("Budget details →"). */
export function Jump({ icon, title, text, onClick }) {
  return (
    <button className="jump" onClick={onClick}>
      <span className="jump-icon"><Icon name={icon} /></span>
      <span className="jump-text"><b>{title}</b>{text && <span>{text}</span>}</span>
      <Icon name="arrow" size={16} />
    </button>
  );
}

export default function Summary({ data, go, pid, agent }) {
  if (!data.setup_complete) return <NotReady data={data} />;
  const h = data.headline; const b = h.budget; const s = h.schedule;
  return (
    <>
      <div className="grid cols-4">
        <Kpi icon="progress" label="Progress" value={`${Math.round(h.percent_complete)}%`} sub={`Plan says ${Math.round(h.planned_percent)}% should be done by now.`}>
          <div className="bar" style={{ marginTop: 10 }} role="img" aria-label={`${Math.round(h.percent_complete)} percent complete`}><div style={{ width: `${h.percent_complete}%` }} /></div>
        </Kpi>
        <Kpi icon="budget" label="Money spent so far" value={pkr(b.spent)} badge={<Badge status={b.status} />} sub={`Budget ${pkr(b.bac)}.`} />
        <Kpi icon="schedule" label="Expected finish" value={s.forecast_end ? dateText(s.forecast_end) : '—'} badge={<Badge status={s.status} />} sub={`Planned finish ${dateText(s.planned_end)}.`} />
        <Kpi icon="safety" label="Site safety & quality" value={<Badge status={h.safety.status} />} sub={h.safety.text} />
      </div>
      <div className="split" style={{ marginTop: 16 }}>
        <div className="card">
          <h2>Needs attention</h2>
          <Alerts alerts={data.alerts} />
        </div>
        <div className="card">
          <h2>Explore the report</h2>
          <div className="jump-list">
            <Jump icon="budget" title="Budget details" text="Where the money went and the expected final cost." onClick={() => go('budget')} />
            <Jump icon="progress" title="Progress and schedule" text="How much is built and when it will finish." onClick={() => go('progress')} />
            <Jump icon="safety" title="Safety issues" text="Open issues found by the site cameras." onClick={() => go('safety')} />
          </div>
        </div>
      </div>
      {agent?.enabled && <div style={{ marginTop: 16 }}><BriefCard pid={pid} staff={false} /></div>}
      <Footnote data={data} />
    </>
  );
}
