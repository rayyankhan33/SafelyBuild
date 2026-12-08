// Pieces shared by the investor pages.

export const NotReady = ({ data }) => (
  <div className="card state">
    <div className="icon" aria-hidden>…</div>
    <h2>Figures are not ready yet</h2>
    <div style={{ maxWidth: 520 }}>{data.setup_hint}</div>
  </div>
);

export function Footnote({ data }) {
  return (
    <p className="tiny" style={{ marginTop: 20, maxWidth: 900 }}>{data.evidence?.note} {data.evidence?.gap ? 'Some cameras have not reported recently, so the most recent figures may lag. ' : ''}
      {data.cost?.scope === 'total'
        ? 'Costs cover materials (measured from site cameras), labour, equipment and overheads (from the daily crew and equipment log at rates fixed at the start of the project). '
        : 'Costs cover materials only (cement, sand, aggregate, steel, bricks); labour and equipment are not included yet. '}
      Quantities are estimated from images and carry measurement error.</p>
  );
}
