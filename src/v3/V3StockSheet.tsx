import { useEffect } from "react";
import { formatINR, formatPct, formatShortDate } from "../api";
import type { ModelComparisonRow } from "../components/StockSheet";
import type { ModelType, StockPrediction } from "../types";
import { CombinedChart } from "./CombinedChart";
import type { CandlestickEntry } from "./types";

interface V3SheetProps {
  stock: StockPrediction | null;
  candleInfo: CandlestickEntry | null;
  rank: number | null;
  modelType: ModelType;
  modelLabel: string;
  comparisonRows: ModelComparisonRow[];
  isWatched: boolean;
  onToggleWatch: (symbol: string) => void;
  onSelectModel: (modelId: string) => void;
  onClose: () => void;
}

export function V3StockSheet({
  stock,
  candleInfo,
  rank,
  modelType,
  modelLabel,
  comparisonRows,
  isWatched,
  onToggleWatch,
  onSelectModel,
  onClose,
}: V3SheetProps) {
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
  const tech = candleInfo?.technicals;
  const patterns = candleInfo?.patterns ?? [];

  return (
    <div className="sheet-backdrop" onClick={onClose} role="presentation">
      <section
        className="sheet sheet-wide"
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
            ISSUE {rank ? String(rank).padStart(2, "0") : "—"} ·{" "}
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
            <span>{modelLabel} 5-day</span>
          </div>
        </div>

        {/* Continuous Actual -> Forecast chart */}
        <div className="chart-section">
          <div className="chart-section-head">
            <span>ACTUAL CANDLES → {modelLabel.toUpperCase()} PROJECTION</span>
            <span className="chart-legend">
              <i className="leg-up" /> Rising <i className="leg-dn" /> Falling
            </span>
          </div>
          <CombinedChart
            stock={stock}
            actualCandles={candleInfo?.recent_candles ?? []}
            modelType={modelType}
          />
        </div>

        {/* Steve Nison Candlestick Pattern Readings */}
        {patterns.length > 0 && (
          <div className="nison-box">
            <span className="kicker">
              Candlestick Readings · TA-Lib + Nison (1991)
            </span>
            {patterns.map((p) => (
              <div key={p.id} className={`nison-item bias-${p.bias}`}>
                <div className="nison-item-head">
                  <span className="nison-kanji">{p.kanji}</span>
                  <strong>{p.name}</strong>
                  <em className="nison-jp">({p.japanese})</em>
                  <span className={`nison-bias ${p.bias}`}>
                    {p.bias.toUpperCase()} · {"●".repeat(p.strength)}
                    {"○".repeat(3 - p.strength)}
                  </span>
                </div>
                <p className="nison-note">{p.note}</p>
              </div>
            ))}
          </div>
        )}

        {/* Technical Context Strip */}
        {tech && (
          <div className="tech-strip">
            <div>
              <span>RSI (14)</span>
              <strong
                className={
                  tech.rsi14 !== null && tech.rsi14 < 30
                    ? "text-bull"
                    : tech.rsi14 !== null && tech.rsi14 > 70
                      ? "text-bear"
                      : ""
                }
              >
                {tech.rsi14 ?? "—"}
              </strong>
            </div>
            <div>
              <span>10D Trend</span>
              <strong>{tech.trend_10d.toUpperCase()}</strong>
            </div>
            <div>
              <span>vs EMA20</span>
              <strong className={tech.ema20_gap_pct >= 0 ? "text-bull" : "text-bear"}>
                {formatPct(tech.ema20_gap_pct)}
              </strong>
            </div>
            <div>
              <span>Volume</span>
              <strong>{tech.vol_ratio20}×</strong>
            </div>
            <div>
              <span>ATR%</span>
              <strong>{tech.atr14_pct ?? "—"}%</strong>
            </div>
            <div>
              <span>MACD Hist</span>
              <strong
                className={
                  typeof tech.macd_hist === "number"
                    ? tech.macd_hist >= 0
                      ? "text-bull"
                      : "text-bear"
                    : ""
                }
              >
                {typeof tech.macd_hist === "number"
                  ? `${tech.macd_hist >= 0 ? "+" : ""}${tech.macd_hist.toFixed(2)}`
                  : "—"}
              </strong>
            </div>
            <div>
              <span>ADX (14)</span>
              <strong>{tech.adx14 ?? "—"}</strong>
            </div>
            <div>
              <span>BB %B</span>
              <strong>
                {typeof tech.bb_pct === "number"
                  ? `${Math.round(tech.bb_pct * 100)}%`
                  : "—"}
              </strong>
            </div>
            <div>
              <span>Stoch %K</span>
              <strong
                className={
                  typeof tech.stoch_k === "number" && tech.stoch_k < 20
                    ? "text-bull"
                    : typeof tech.stoch_k === "number" && tech.stoch_k > 80
                      ? "text-bear"
                      : ""
                }
              >
                {tech.stoch_k ?? "—"}
              </strong>
            </div>
            <div>
              <span>5D Actual</span>
              <strong className={tech.ret_5d_pct >= 0 ? "text-bull" : "text-bear"}>
                {formatPct(tech.ret_5d_pct)}
              </strong>
            </div>
          </div>
        )}

        {/* Side-by-side model comparison */}
        {comparisonRows.length > 1 && (
          <div className="compare-strip">
            <span className="kicker">Oracle Comparison · Tap to switch</span>
            <div className="compare-grid">
              {comparisonRows.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  className={`compare-cell ${row.isCurrent ? "current" : ""}`}
                  onClick={() => onSelectModel(row.id)}
                >
                  <span className="compare-label">{row.label}</span>
                  <strong className={row.predReturnPct >= 0 ? "text-bull" : "text-bear"}>
                    {formatPct(row.predReturnPct)}
                  </strong>
                </button>
              ))}
            </div>
          </div>
        )}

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
            <span className="metric-label">
              {modelType === "quantile" ? "p10 – p90 Band" : "Projected Range"}
            </span>
            <strong className="metric-value">
              {formatINR(lowMin)} – {formatINR(highMax)}
            </strong>
          </div>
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
                  <th>Δ</th>
                </tr>
              ) : (
                <tr>
                  <th>Date</th>
                  <th>{modelType === "quantile" ? "p10" : "Low"}</th>
                  <th>{modelType === "quantile" ? "Median" : "Mean"}</th>
                  <th>{modelType === "quantile" ? "p90" : "High"}</th>
                  <th>Δ</th>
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
