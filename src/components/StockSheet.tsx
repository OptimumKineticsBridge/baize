import { useEffect } from "react";
import { formatINR, formatPct, formatShortDate } from "../api";
import type { StockPrediction } from "../types";
import { ForecastChart } from "./ForecastChart";

interface StockSheetProps {
  stock: StockPrediction | null;
  isWatched: boolean;
  onToggleWatch: (symbol: string) => void;
  onClose: () => void;
}

export function StockSheet({
  stock,
  isWatched,
  onToggleWatch,
  onClose,
}: StockSheetProps) {
  useEffect(() => {
    if (!stock) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [stock, onClose]);

  if (!stock) return null;

  const isBull = stock.pred_return_pct >= 0;
  const highMax = Math.max(...stock.forecast.map((d) => d.high));
  const lowMin = Math.min(...stock.forecast.map((d) => d.low));
  const highVolatility = Math.abs(stock.pred_return_pct) >= 10;

  return (
    <div className="sheet-backdrop" onClick={onClose} role="presentation">
      <section
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-handle" aria-hidden="true" />

        <div className="sheet-header">
          <div>
            <div className="sheet-symbol-row">
              <h2 id="sheet-title">{stock.symbol}</h2>
              <span className={`pct-pill ${isBull ? "bull" : "bear"}`}>
                {formatPct(stock.pred_return_pct)}
              </span>
            </div>
            <p className="sheet-company">{stock.name}</p>
          </div>
          <div className="sheet-actions">
            <button
              type="button"
              className={`icon-btn ${isWatched ? "active" : ""}`}
              onClick={() => onToggleWatch(stock.symbol)}
              aria-label={isWatched ? "Remove from watchlist" : "Add to watchlist"}
              title={isWatched ? "Remove from watchlist" : "Add to watchlist"}
            >
              {isWatched ? "★" : "☆"}
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label="Close"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="sheet-metrics">
          <div className="metric-box">
            <span className="metric-label">Last Close</span>
            <strong className="metric-value">{formatINR(stock.last_close)}</strong>
            <span className="metric-sub">{formatShortDate(stock.last_market_date)}</span>
          </div>
          <div className="metric-box">
            <span className="metric-label">Target ({stock.forecast.length}d)</span>
            <strong className={`metric-value ${isBull ? "text-bull" : "text-bear"}`}>
              {formatINR(stock.pred_end_close)}
            </strong>
            <span className="metric-sub">
              {isBull ? "+" : ""}
              {formatINR(stock.pred_end_close - stock.last_close)}
            </span>
          </div>
          <div className="metric-box metric-box-wide">
            <span className="metric-label">Projected Range</span>
            <strong className="metric-value">
              {formatINR(lowMin)} – {formatINR(highMax)}
            </strong>
            <span className="metric-sub">Across forecast highs &amp; lows</span>
          </div>
        </div>

        {highVolatility && (
          <div className="volatility-note">
            High swing forecast ({formatPct(stock.pred_return_pct)}). Treat large
            zero-shot moves with extra caution — sampling variance or recent
            corporate actions may amplify predictions.
          </div>
        )}

        <div className="chart-card">
          <div className="chart-card-header">
            <span>OHLC Forecast Trajectory</span>
            <span className="chart-legend">
              <i className="dot-bull" /> Up candle <i className="dot-bear" /> Down candle
            </span>
          </div>
          <ForecastChart stock={stock} />
        </div>

        <div className="table-wrap">
          <table className="ohlc-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Open</th>
                <th>High</th>
                <th>Low</th>
                <th>Close</th>
              </tr>
            </thead>
            <tbody>
              {stock.forecast.map((day) => {
                const diffPct =
                  ((day.close - stock.last_close) / stock.last_close) * 100;
                return (
                  <tr key={day.date}>
                    <td>{formatShortDate(day.date)}</td>
                    <td>{day.open.toFixed(1)}</td>
                    <td className="text-bull">{day.high.toFixed(1)}</td>
                    <td className="text-bear">{day.low.toFixed(1)}</td>
                    <td>
                      <strong>{day.close.toFixed(1)}</strong>
                      <small className={diffPct >= 0 ? "text-bull" : "text-bear"}>
                        {formatPct(diffPct)}
                      </small>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
