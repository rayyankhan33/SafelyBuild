// Engineer's technical overview: variances, indices and the method behind them. The plain-language
// story told to investors lives on the investor pages, not here.
import CostBreakdown from '../../components/CostBreakdown.jsx';
import { Badge, DailySpendChart, Kpi, MoneyChart, ProductivityChart, ProgressChart } from '../../components.jsx';
import { dateText, pkr } from '../../api.js';

export default function Overview({ data }) {
  if (!data.setup_complete) {
    return <div className="note">Setup is not finished. Go to <b>Design &amp; estimate</b>: add elements, create the estimate, then generate the schedule on the <b>Schedule</b> tab.</div>;
  }
  const h = data.headline;
  const m = data.metrics;
  const n = (v) => Number(v).toLocaleString('en-PK');
  const pct = Math.round(h.percent_complete);
  return (
    <>
      <div className="grid cols-4" style={{ marginBottom: 16 }}>
        <Kpi icon="progress" label="Complete" value={`${pct}%`} sub={`Planned ${Math.round(h.planned_percent ?? 0)}% by now.`}>
          <div className="bar" style={{ marginTop: 10 }} role="img" aria-label={`${pct} percent complete`}><div style={{ width: `${h.percent_complete}%` }} /></div>
        </Kpi>
        <Kpi icon="budget" label="Spent (AC)" value={pkr(m.ac)} badge={<Badge status={h.budget.status} />} sub={`of ${pkr(m.bac)} budget`} />
        <Kpi icon="schedule" label="Forecast finish" value={h.schedule.forecast_end ? dateText(h.schedule.forecast_end) : '—'} badge={<Badge status={h.schedule.status} />} sub={`Planned ${dateText(h.schedule.planned_end)}`} />
        <Kpi icon="safety" label="Safety" value={<Badge status={h.safety.status} />} sub={`${m.log_days} daily logs recorded`} />
      </div>
      <div className="card" style={{ marginBottom: 16 }}>
        <h2>Technical status</h2>
        <div className="table-wrap">
          <table>
            <tbody>
              <tr><th>Budget</th><td><Badge status={h.budget.status} /></td><td>{h.budget.technical}</td></tr>
              <tr><th>Schedule</th><td><Badge status={h.schedule.status} /></td><td>{h.schedule.technical}</td></tr>
              <tr><th>Safety</th><td><Badge status={h.safety.status} /></td><td>{h.safety.technical}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="small muted" style={{ marginBottom: 0 }}>
          BAC {n(m.bac)} · PV {n(m.pv)} · EV {n(m.ev)} · AC {n(m.ac)} (PKR) · CV {n(m.cost_variance)} · SV {n(m.schedule_variance)} · {m.log_days} daily logs.
          {' '}Method: {h.budget.method ?? 'EAC = BAC / CPI'}; schedule forecast = planned duration / SPI (ANSI/EIA-748 earned value).
        </p>
      </div>
      <div style={{ marginBottom: 16 }}><CostBreakdown cost={data.cost} showSources /></div>
      {data.cost?.warnings?.map((w) => <div key={w} className="alert warning" style={{ marginBottom: 12 }}><b>!</b><div>{w}</div></div>)}
      <div className="grid cols-2">
        <MoneyChart series={data.series} bac={h.budget.bac} />
        <ProgressChart series={data.series} bac={h.budget.bac} />
        <DailySpendChart series={data.series} />
        <ProductivityChart series={data.series} />
      </div>
    </>
  );
}
