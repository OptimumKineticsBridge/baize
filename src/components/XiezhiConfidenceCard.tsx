import { formatShortDate } from "../api";
import type { StockPrediction, XiezhiSnapshotBundle } from "../types";

interface XiezhiConfidenceCardProps {
  stock: StockPrediction;
  xiezhiBundle: XiezhiSnapshotBundle | null;
}

function describeTrendScore(conf: number): {
  label: string;
  tone: "bull" | "neutral" | "bear";
} {
  if (conf >= 12) return { label: "Strong Uptrend", tone: "bull" };
  if (conf >= 5) return { label: "Uptrend", tone: "bull" };
  if (conf > -3) return { label: "Neutral / Sideways", tone: "neutral" };
  if (conf > -12) return { label: "Weak / Downtrend", tone: "bear" };
  return { label: "Strong Downtrend", tone: "bear" };
}

function explainAlignment(predRet5d: number, conf20d: number): {
  tag: string;
  tone: "bull" | "caution" | "bear";
  text: string;
} {
  const baizeBull = predRet5d > 0.2;
  const baizeBear = predRet5d < -0.2;

  if (baizeBull && conf20d >= 5) {
    return {
      tag: "Aligned Upside",
      tone: "bull",
      text: "Both Baize's 5-day forecast and the wider 20-day trend point higher.",
    };
  }
  if (baizeBull && conf20d < 0) {
    return {
      tag: "Bounce Caution",
      tone: "caution",
      text: "5-day models project a short rebound, but the wider 20-day trend is still negative — higher whipsaw risk.",
    };
  }
  if (baizeBear && conf20d >= 5) {
    return {
      tag: "Pullback in Uptrend",
      tone: "caution",
      text: "5-day forecast leans softer, though the medium-term 20-day trend remains positive.",
    };
  }
  if (baizeBear && conf20d <= -5) {
    return {
      tag: "Weak Across Horizons",
      tone: "bear",
      text: "Both short-term 5-day models and the 20-day trend point down.",
    };
  }
  return {
    tag: "Mixed / Neutral",
    tone: "caution",
    text: "Trend conviction is mild or transitional — wait for stronger alignment before sizing up.",
  };
}

/**
 * Displays Xiezhi's -20 to +20 medium-term trend score with plain-English context
 * so new viewers can spot 5-day bounces vs sustained 20-day trends at a glance.
 */
export function XiezhiConfidenceCard({
  stock,
  xiezhiBundle,
}: XiezhiConfidenceCardProps) {
  const entry = xiezhiBundle?.stocks[stock.symbol.toUpperCase()] ?? null;
  if (!entry) return null;

  const conf = Math.max(-20, Math.min(20, entry.confidence));
  const confText = `${conf > 0 ? "+" : ""}${conf.toFixed(1)}`;
  const trendMeta = describeTrendScore(conf);
  const alignment = explainAlignment(stock.pred_return_pct, conf);
  const regime = xiezhiBundle?.regime;

  // Position fill from 50% (neutral 0) toward 0% (-20) or 100% (+20)
  const fillWidthPct = (Math.abs(conf) / 20) * 50;
  const fillLeftPct = conf >= 0 ? 50 : 50 - fillWidthPct;

  return (
    <section className="dossier-block risk-card xiezhi-card" aria-label="20-Day Trend Conviction">
      <div className="section-head-row">
        <span className="kicker">20-Day Trend Score · Xiezhi</span>
        <span className={`xiezhi-pill xiezhi-pill-${trendMeta.tone}`}>
          {trendMeta.label}
        </span>
      </div>

      <div className="xiezhi-score-row">
        <div className="xiezhi-score-main">
          <strong className={`xiezhi-score-num tone-${trendMeta.tone}`}>
            {confText}
          </strong>
          <span className="xiezhi-score-scale">on −20 to +20 scale</span>
        </div>
        <a
          className="utility-btn utility-link"
          href="https://optimumkineticsbridge.github.io/xiezhi/"
          target="_blank"
          rel="noopener noreferrer"
          title="Open full Xiezhi trend & portfolio engine"
        >
          Xiezhi ↗
        </a>
      </div>

      <div className="xiezhi-meter-wrap" aria-hidden="true">
        <div className="xiezhi-meter-track">
          <div className="xiezhi-meter-zero" />
          <div
            className={`xiezhi-meter-fill tone-bg-${trendMeta.tone}`}
            style={{ left: `${fillLeftPct}%`, width: `${fillWidthPct}%` }}
          />
        </div>
        <div className="xiezhi-meter-labels">
          <span>−20 Downtrend</span>
          <span>0</span>
          <span>+20 Uptrend</span>
        </div>
      </div>

      <div className={`xiezhi-align xiezhi-align-${alignment.tone}`}>
        <strong>{alignment.tag}:</strong> {alignment.text}
      </div>

      <div className="xiezhi-facts">
        <div>
          <span>Market Health</span>
          <strong>
            {regime
              ? regime.status === "CASH_SHIELD"
                ? `Cash Shield (${regime.breadth_above_ema50_pct.toFixed(0)}% breadth)`
                : `Supportive (${regime.breadth_above_ema50_pct.toFixed(0)}% breadth)`
              : "—"}
          </strong>
        </div>
        <div>
          <span>20D Vol · Ref. Stop</span>
          <strong>
            {typeof entry.ann_vol_pct === "number" ? `${entry.ann_vol_pct.toFixed(1)}% vol` : "—"}
            {typeof entry.stop_pct === "number" ? ` · −${entry.stop_pct.toFixed(1)}%` : ""}
          </strong>
        </div>
      </div>

      <p className="risk-disclaimer">
        Scores above +10 show sustained multi-month momentum + 20-day ML strength; negative
        scores warn against counter-trend chases
        {xiezhiBundle?.last_market_date
          ? ` (as of ${formatShortDate(xiezhiBundle.last_market_date)}).`
          : "."}
      </p>
    </section>
  );
}
