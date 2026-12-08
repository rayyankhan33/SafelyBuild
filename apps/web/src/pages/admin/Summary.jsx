// Administrator's summary: is this project set up and is the evidence flowing? Administrators do not enter
// project content and do not run the project; they keep the system and its access in order.
import { Alerts, Kpi } from '../../components.jsx';
import { dateText, pkr } from '../../api.js';
import { Jump } from '../investor/Summary.jsx';

export default function Summary({ data, go }) {
  const cams = data.evidence?.cameras ?? [];
  const count = (st) => cams.filter((c) => c.status === st).length;
  const p = data.project;
  return (
    <>
      <div className="grid cols-4">
        <Kpi icon="design" label="Project setup" value={data.setup_complete ? 'Complete' : 'Not finished'} sub={data.setup_complete ? 'BOQ, budget and schedule entered by the engineer.' : 'Waiting for the engineer to enter the BOQ, budget and schedule.'} />
        <Kpi icon="cameras" label="Cameras reporting" value={`${count('ok')} of ${cams.filter((c) => ['ok', 'stale', 'never'].includes(c.status)).length}`} sub={`${count('stale') + count('never')} overdue or never reported`} />
        <Kpi icon="budget" label="Budget on record" value={p.budget_pkr ? pkr(p.budget_pkr) : '—'} sub="Set by the engineer; changing it will need your approval and an investor's." />
        <Kpi icon="schedule" label="Planned finish" value={dateText(p.planned_end_date)} sub={`Started ${dateText(p.start_date)}`} />
      </div>
      {data.evidence?.uncovered_tasks?.length > 0 && <div className="alert warning" style={{ marginTop: 16 }}><b aria-hidden>!</b><div className="small">No camera covers: {data.evidence.uncovered_tasks.join(', ')}. Their progress cannot be measured; install cameras for them.</div></div>}
      <div className="split" style={{ marginTop: 16 }}>
        <div className="card">
          <h2>Open system and project warnings</h2>
          <Alerts alerts={data.alerts} />
          <p className="tiny" style={{ margin: '10px 0 0' }}>Read-only here. The engineer acknowledges warnings.</p>
        </div>
        <div className="card">
          <h2>Manage this project</h2>
          <div className="jump-list">
            <Jump icon="cameras" title="Cameras" text="Install, enable and check site cameras." onClick={() => go('cameras')} />
            <Jump icon="prices" title="Price book" text="Material prices used for estimates." onClick={() => go('prices')} />
            <Jump icon="access" title="Who can see this project" text="Add or remove engineers and investors." onClick={() => go('access')} />
            <Jump icon="audit" title="Audit log" text="Every change, recorded and uneditable." onClick={() => go('audit')} />
          </div>
        </div>
      </div>
    </>
  );
}
