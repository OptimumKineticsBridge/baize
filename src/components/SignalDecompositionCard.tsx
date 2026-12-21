import { decomposeSignals } from "../signalDecomposition";
import type { ConsensusCalibration, StockPrediction } from "../types";
import type { CandlestickEntry } from "../v3/types";

interface SignalDecompositionCardProps {
  stock: StockPrediction;
  rank: number | null;
  totalStocks: number | null;
  candleInfo: CandlestickEntry | null;
  calibration?: ConsensusCalibration | null;
}

const DIR_LABEL: Record<string, string> = {
  bullish: "BULLISH",
  bearish: "BEARISH",
  neutral: "NEUTRAL",
  missing: "NO DATA",
};

export function SignalDecompositionCard({
  stock,
  rank,
  totalStocks,
  candleInfo,
  calibration = null,
}: SignalDecompositionCardProps) {
  const result = decomposeSignals({
    stock,
    rank,
    totalStocks,
    candleInfo,
    calibration,
  });

  return (
    <section className="dossier-block decomp-card" aria-label="Signal decomposition">
      <div className="decomp-head">
        <div>
          <span className="kicker">Signal Decomposition · Confluence &amp; Conflicts</span>
          <p className="decomp-tally">
            {result.bullCount} bullish · {result.bearCount} bearish · {result.neutralCount} neutral
          </p>
        </div>
        <span className={`decomp-badge status-${result.status}`}>
          {result.statusLabel}
        </span>
      </div>

      <div className="decomp-grid">
        {result.pillars.map((pillar) => (
          <div key={pillar.id} className={`decomp-cell dir-${pillar.direction}`}>
            <div className="decomp-cell-top">
              <span className="decomp-pillar-label">{pillar.label}</span>
              <span className={`decomp-dir-tag dir-${pillar.direction}`}>
                {DIR_LABEL[pillar.direction]}
              </span>
            </div>
            <strong className="decomp-headline">{pillar.headline}</strong>
            <span className="decomp-detail">{pillar.detail}</span>
          </div>
        ))}
      </div>

      {result.conflicts.length > 0 && (
        <div className="decomp-conflicts" role="note">
          <strong>Detected Conflicts</strong>
          <ul>
            {result.conflicts.map((msg) => (
              <li key={msg}>{msg}</li>
            ))}
          </ul>
        </div>
      )}

      {result.modelNote && <p className="decomp-model-note">{result.modelNote}</p>}

      <p className="decomp-footnote">
        Side-by-side directional audit across independent signals — not a calibrated
        probability score.
      </p>
    </section>
  );
}
