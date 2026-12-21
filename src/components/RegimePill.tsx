import { formatPct } from "../api";
import type { MarketRegime } from "../types";

interface RegimePillProps {
  regime?: MarketRegime | null;
}

export function RegimePill({ regime }: RegimePillProps) {
  if (!regime) return null;

  return (
    <div className={`regime-strip tone-${regime.tone}`} role="status">
      <div className="regime-main">
        <span className="kicker">Market Regime</span>
        <span className={`regime-badge tone-${regime.tone}`}>{regime.label}</span>
      </div>
      <div className="regime-metrics">
        <span>
          Nifty 50{" "}
          <strong>
            {formatPct(regime.nifty50.vs_ema50_pct)} vs EMA50
          </strong>{" "}
          · {formatPct(regime.nifty50.vs_ema200_pct)} vs 200
        </span>
        <span>
          Breadth{" "}
          <strong>{regime.breadth.pct_above_ema50.toFixed(0)}% &gt; EMA50</strong> ·{" "}
          {regime.breadth.pct_advancing.toFixed(0)}% adv
        </span>
        <span>
          Vol{" "}
          <strong>
            {regime.volatility.median_atr20_pct.toFixed(2)}% ATR
          </strong>{" "}
          ({regime.volatility.label})
        </span>
      </div>
    </div>
  );
}
