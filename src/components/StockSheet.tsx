import { useEffect } from "react";
import { formatINR, formatPct, formatShortDate } from "../api";
import type { StockPrediction } from "../types";
import { ForecastChart } from "./ForecastChart";

interface StockSheetProps {
  stock: StockPrediction | null;
  rank: number | null;
  isWatched: boolean;
  onToggleWatch: (symbol: string) => void;
  onClose: () => void;
}

export function StockSheet({
  stock,
  rank,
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
        <div className="sheet-watermark" aria-hidden="true">
          白泽
        </div>

        <div className="sheet-topbar">
          <span className="sheet-folio">
            ISSUE NO. {rank ? String(rank).padStart(2, "0") : "—"} ·{" "}
            {formatShortDate(stock.last_market_date).toUpperCase()}
          </span>
          <div className="sheet-actions">
            <button
              type="button"
              className={`sheet-action-btn ${isWatched ? "active" : ""}`}
              onClick={() => onToggleWatch(stock.symbol)}
            >
              {isWatched ? "★ PINNED" : "☆ PIN"}
            </button>
            <button
              type="button"
              className="sheet-action-btn"
              onClick={onClose}
              aria-label="Close dossier"
            >
              CLOSE ×
            </button>
          </div>
        </div>

        <div className="sheet-header">
          <div className="sheet-title-block">
            <h2 id="sheet-title">{stock.symbol}</h2>
            <p className="sheet-company">{stock.name}</p>
          </div>
          <div className={`sheet-return ${isBull ? "text-bull" : "text-bear"}`}>
            {formatPct(stock.pred_return_pct)}
            <span>5-day outlook</span>
          </div>
        </div>

        <div className="sheet-metrics">
          <div className="sheet-metric">
            <span className="metric-label">Last Close</span>
            <strong className="metric-value">{formatINR(stock.last_close)}</strong>
          </div>
          <div className="sheet-metric">
            <span className="metric-label">Projected Close</span>
            <strong className={`metric-value ${isBull ? "text-bull" : "text-bear"}`}>
              {formatINR(stock.pred_end_close)}
            </strong>
          </div>
          <div className="sheet-metric">
            <span className="metric-label">5-Day Spread</span>
            <strong className="metric-value">
              {formatINR(lowMin)} – {formatINR(highMax)}
            </strong>
          </div>
        </div>

        {highVolatility && (
          <p className="volatility-note">
            <strong>Caution · High Swing:</strong> Zero-shot forecast projects a{" "}
            {formatPct(stock.pred_return_pct)} move. Sampling variance or recent
            splits/bonuses can exaggerate short-horizon paths.
          </p>
        )}

        <div className="chart-section">
          <div className="chart-section-head">
            <span>FIVE-DAY OHLC TRAJECTORY</span>
            <span className="chart-legend">
              <i className="leg-up" /> Rising <i className="leg-dn" /> Falling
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
                <th>Δ vs Last</th>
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
                    <td>{day.high.toFixed(1)}</td>
                    <td>{day.low.toFixed(1)}</td>
                    <td className="col-strong">{day.close.toFixed(1)}</td>
                    <td className={diffPct >= 0 ? "text-bull" : "text-bear"}>
                      {formatPct(diffPct)}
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
