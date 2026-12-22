import { tradingViewChartUrl } from "../chartUrl";

interface OutOfCoverageCardProps {
  symbol: string;
  onBack: () => void;
}

/** Graceful fallback when deep-linking a ticker outside Baize's Nifty 500 universe. */
export function OutOfCoverageCard({ symbol, onBack }: OutOfCoverageCardProps) {
  return (
    <section className="scorecard-shell" aria-label="Ticker coverage notice">
      <div className="models-nav-bar">
        <button type="button" className="dossier-back-btn" onClick={onBack}>
          ← All Stocks
        </button>
        <a
          className="dossier-back-btn"
          href={tradingViewChartUrl(symbol)}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open {symbol} on TradingView ↗
        </a>
      </div>
      <header className="scorecard-head">
        <div>
          <h2 className="scorecard-title">{symbol}</h2>
          <p className="scorecard-sub">
            {symbol} is outside <em>baize</em>&apos;s current Nifty 500 forecast universe. You
            can inspect its live NSE candlestick chart directly on TradingView above, or browse
            Nifty 500 AI forecasts on the front page.
          </p>
        </div>
      </header>
    </section>
  );
}
