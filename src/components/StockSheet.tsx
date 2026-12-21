import { useEffect } from "react";
import { formatINR, formatPct, formatShortDate } from "../api";
import type { ModelType, StockPrediction } from "../types";
import { ForecastChart } from "./ForecastChart";

export interface ModelComparisonRow {
  id: string;
  label: string;
  predReturnPct: number;
  isCurrent: boolean;
}

interface StockSheetProps {
  stock: StockPrediction | null;
  rank: number | null;
  modelType: ModelType;
  modelLabel: string;
  comparisonRows: ModelComparisonRow[];
  isWatched: boolean;
  onToggleWatch: (symbol: string) => void;
  onSelectModel: (modelId: string) => void;
  onClose: () => void;
}

export function StockSheet({
  stock,
  rank,
  modelType,
  modelLabel,
  comparisonRows,
  isWatched,
  onToggleWatch,
  onSelectModel,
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
            {modelLabel.toUpperCase()} ·{" "}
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
            <span>
              {modelType === "quantile"
                ? "median 5-day"
                : modelType === "consensus"
                  ? "consensus 5-day"
                  : "5-day outlook"}
            </span>
          </div>
        </div>

        <div className="sheet-metrics">
          <div className="sheet-metric">
            <span className="metric-label">Last Close</span>
            <strong className="metric-value">{formatINR(stock.last_close)}</strong>
          </div>
          <div className="sheet-metric">
            <span className="metric-label">
              {modelType === "quantile" ? "Median Target" : "Projected Close"}
            </span>
            <strong className={`metric-value ${isBull ? "text-bull" : "text-bear"}`}>
              {formatINR(stock.pred_end_close)}
            </strong>
          </div>
          <div className="sheet-metric">
            <span className="metric-label">
              {modelType === "quantile"
                ? "p10 – p90 Band"
                : modelType === "consensus"
                  ? "Model Spread"
                  : "5-Day Spread"}
            </span>
            <strong className="metric-value">
              {formatINR(lowMin)} – {formatINR(highMax)}
            </strong>
          </div>
        </div>

        {comparisonRows.length > 1 && (
          <div className="compare-strip">
            <span className="kicker">Oracle Comparison · Tap to switch</span>
            <div className="compare-grid">
              {comparisonRows.map((row) => {
                const rBull = row.predReturnPct >= 0;
                return (
                  <button
                    key={row.id}
                    type="button"
                    className={`compare-cell ${row.isCurrent ? "current" : ""}`}
                    onClick={() => onSelectModel(row.id)}
                  >
                    <span className="compare-label">{row.label}</span>
                    <strong className={rBull ? "text-bull" : "text-bear"}>
                      {formatPct(row.predReturnPct)}
                    </strong>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {highVolatility && (
          <p className="volatility-note">
            <strong>Caution · High Swing:</strong> Forecast projects a{" "}
            {formatPct(stock.pred_return_pct)} move. Sampling variance or recent
            corporate actions can exaggerate short-horizon paths.
          </p>
        )}

        <div className="chart-section">
          <div className="chart-section-head">
            <span>
              {modelType === "ohlc"
                ? "FIVE-DAY OHLC TRAJECTORY"
                : modelType === "quantile"
                  ? "PROBABILISTIC p10–p90 FAN & MEDIAN"
                  : "MODEL SPREAD & MEAN CLOSE"}
            </span>
            <span className="chart-legend">
              {modelType === "ohlc" ? (
                <>
                  <i className="leg-up" /> Rising <i className="leg-dn" /> Falling
                </>
              ) : (
                <>Shaded band</>
              )}
            </span>
          </div>
          <ForecastChart stock={stock} modelType={modelType} />
        </div>

        <div className="table-wrap">
          <table className="ohlc-table">
            <thead>
              {modelType === "ohlc" ? (
                <tr>
                  <th>Date</th>
                  <th>Open</th>
                  <th>High</th>
                  <th>Low</th>
                  <th>Close</th>
                  <th>Δ vs Last</th>
                </tr>
              ) : modelType === "quantile" ? (
                <tr>
                  <th>Date</th>
                  <th>p10</th>
                  <th>Median</th>
                  <th>p90</th>
                  <th>Δ vs Last</th>
                </tr>
              ) : (
                <tr>
                  <th>Date</th>
                  <th>Low Est.</th>
                  <th>Mean</th>
                  <th>High Est.</th>
                  <th>Δ vs Last</th>
                </tr>
              )}
            </thead>
            <tbody>
              {stock.forecast.map((day) => {
                const diffPct =
                  ((day.close - stock.last_close) / stock.last_close) * 100;
                return modelType === "ohlc" ? (
                  <tr key={day.date}>
                    <td>{formatShortDate(day.date)}</td>
                    <td>{(day.open ?? day.close).toFixed(1)}</td>
                    <td>{day.high.toFixed(1)}</td>
                    <td>{day.low.toFixed(1)}</td>
                    <td className="col-strong">{day.close.toFixed(1)}</td>
                    <td className={diffPct >= 0 ? "text-bull" : "text-bear"}>
                      {formatPct(diffPct)}
                    </td>
                  </tr>
                ) : (
                  <tr key={day.date}>
                    <td>{formatShortDate(day.date)}</td>
                    <td>{(day.p10 ?? day.low).toFixed(1)}</td>
                    <td className="col-strong">
                      {(day.p50 ?? day.close).toFixed(1)}
                    </td>
                    <td>{(day.p90 ?? day.high).toFixed(1)}</td>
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
