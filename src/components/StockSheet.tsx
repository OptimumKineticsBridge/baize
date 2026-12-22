import { useEffect } from "react";
import { formatINR, formatPct, formatShortDate, getStockTurnoverCr } from "../api";
import type {
  ConsensusCalibration,
  ModelType,
  StockHistoryRow,
  StockPrediction,
  XiezhiSnapshotBundle,
} from "../types";
import type { CandlestickEntry } from "../v3/types";
import { ForecastChart } from "./ForecastChart";
import { SignalDecompositionCard } from "./SignalDecompositionCard";
import { StockTrackRecordCard } from "./StockTrackRecordCard";
import { XiezhiConfidenceCard } from "./XiezhiConfidenceCard";

export interface ModelComparisonRow {
  id: string;
  label: string;
  predReturnPct: number;
  isCurrent: boolean;
}

interface StockSheetProps {
  stock: StockPrediction | null;
  candleInfo?: CandlestickEntry | null;
  activeModelId?: string;
  stockHistoryRows?: StockHistoryRow[];
  xiezhiBundle?: XiezhiSnapshotBundle | null;
  rank: number | null;
  totalStocks?: number | null;
  calibration?: ConsensusCalibration | null;
  modelType: ModelType;
  modelLabel: string;
  comparisonRows: ModelComparisonRow[];
  isWatched: boolean;
  prevSymbol: string | null;
  nextSymbol: string | null;
  onNavigateSymbol: (symbol: string) => void;
  onToggleWatch: (symbol: string) => void;
  onSelectModel: (modelId: string) => void;
  onClose: () => void;
}

export function StockSheet({
  stock,
  candleInfo = null,
  activeModelId = "lgbm-5d",
  stockHistoryRows = [],
  xiezhiBundle = null,
  rank,
  totalStocks = null,
  calibration = null,
  modelType,
  modelLabel,
  comparisonRows,
  isWatched,
  prevSymbol,
  nextSymbol,
  onNavigateSymbol,
  onToggleWatch,
  onSelectModel,
  onClose,
}: StockSheetProps) {
  useEffect(() => {
    if (!stock) return;
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [stock?.symbol]);

  useEffect(() => {
    if (!stock) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && prevSymbol) onNavigateSymbol(prevSymbol);
      if (e.key === "ArrowRight" && nextSymbol) onNavigateSymbol(nextSymbol);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stock, prevSymbol, nextSymbol, onNavigateSymbol, onClose]);

  if (!stock) return null;

  const isBull = stock.pred_return_pct >= 0;
  const highMax = Math.max(...stock.forecast.map((d) => d.high));
  const lowMin = Math.min(...stock.forecast.map((d) => d.low));
  const highVolatility = Math.abs(stock.pred_return_pct) >= 10;
  const tech = candleInfo?.technicals;
  const tvCr = getStockTurnoverCr(stock, candleInfo ?? undefined);

  return (
    <article className="dossier-page" aria-labelledby="sheet-title">
      <div className="dossier-nav">
        <button type="button" className="dossier-back-btn" onClick={onClose}>
          ← Ledger
        </button>

        <div className="dossier-pager">
          <button
            type="button"
            className="sheet-action-btn"
            disabled={!prevSymbol}
            onClick={() => prevSymbol && onNavigateSymbol(prevSymbol)}
            title={prevSymbol ? `Previous: ${prevSymbol}` : "First constituent"}
          >
            ← Prev
          </button>
          <button
            type="button"
            className="sheet-action-btn"
            disabled={!nextSymbol}
            onClick={() => nextSymbol && onNavigateSymbol(nextSymbol)}
            title={nextSymbol ? `Next: ${nextSymbol}` : "Last constituent"}
          >
            Next →
          </button>
        </div>
      </div>

      <div className="dossier-folio-row">
        <span className="sheet-folio">
          ISSUE NO. {rank ? String(rank).padStart(2, "0") : "—"} ·{" "}
          {modelLabel.toUpperCase()} ·{" "}
          {formatShortDate(stock.last_market_date).toUpperCase()}
        </span>
        <button
          type="button"
          className={`sheet-action-btn ${isWatched ? "active" : ""}`}
          onClick={() => onToggleWatch(stock.symbol)}
        >
          {isWatched ? "★ PINNED" : "☆ PIN"}
        </button>
      </div>

      <header className="dossier-header">
        <div className="sheet-watermark dossier-watermark" aria-hidden="true">
          白泽
        </div>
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
      </header>

      <div className="sheet-metrics dossier-metrics">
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
          <div className="sheet-metric desktop-only">
            <span className="metric-label">Universe Rank</span>
            <strong className="metric-value">
              {rank && totalStocks ? `#${rank} / ${totalStocks}` : rank ? `#${rank}` : "—"}
            </strong>
          </div>
          <div className="sheet-metric desktop-only">
            <span className="metric-label">20D Turnover · Vol×</span>
            <strong className="metric-value">
              {tvCr != null ? `₹${tvCr.toFixed(1)} Cr` : "—"}
              {tech ? ` · ${tech.vol_ratio20.toFixed(1)}×` : ""}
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

        <div className="dossier-grid">
          <div className="dossier-primary">
            <div className="chart-section">
              <div className="chart-section-head">
                <span>
                  {candleInfo?.recent_candles?.length ? "CANDLES + VOLUME → " : ""}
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
                    <>Median + p10/p90 bounds</>
                  )}
                </span>
              </div>
            <ForecastChart
                stock={stock}
                modelType={modelType}
                actualCandles={candleInfo?.recent_candles ?? []}
              />
            </div>

            {tech && (
              <section className="dossier-block tech-matrix-card desktop-only" aria-label="Full technical telemetry">
                <div className="desk-head">
                  <span className="kicker">Multi-Horizon Price &amp; Technical Matrix</span>
                  <span className="desk-meta">
                    10D Trend: {tech.trend_10d.toUpperCase()} ·{" "}
                    {tech.ema20_above_50 ? "EMA20 > EMA50" : "EMA20 < EMA50"}
                  </span>
                </div>
                <div className="tech-matrix-grid">
                  <div>
                    <span className="metric-label">1D / 5D / 20D Ret</span>
                    <strong className="metric-value">
                      {typeof tech.ret_1d_pct === "number" ? formatPct(tech.ret_1d_pct) : "—"} /{" "}
                      {formatPct(tech.ret_5d_pct)} / {formatPct(tech.ret_20d_pct)}
                    </strong>
                  </div>
                  <div>
                    <span className="metric-label">RSI (14) · Stoch %K</span>
                    <strong className="metric-value">
                      {tech.rsi14 != null ? tech.rsi14.toFixed(1) : "—"} ·{" "}
                      {tech.stoch_k != null ? tech.stoch_k.toFixed(0) : "—"}
                    </strong>
                  </div>
                  <div>
                    <span className="metric-label">ADX (14) · MACD Hist</span>
                    <strong className="metric-value">
                      {tech.adx14 != null ? tech.adx14.toFixed(1) : "—"} ·{" "}
                      {tech.macd_hist != null ? tech.macd_hist.toFixed(2) : "—"}
                    </strong>
                  </div>
                  <div>
                    <span className="metric-label">vs EMA20 / EMA50</span>
                    <strong className="metric-value">
                      {formatPct(tech.ema20_gap_pct)} / {formatPct(tech.ema50_gap_pct)}
                    </strong>
                  </div>
                  <div>
                    <span className="metric-label">Bollinger %B · ATR14</span>
                    <strong className="metric-value">
                      {tech.bb_pct != null ? `${(tech.bb_pct * 100).toFixed(0)}%` : "—"} ·{" "}
                      {tech.atr14_pct != null ? `${tech.atr14_pct.toFixed(2)}%` : "—"}
                    </strong>
                  </div>
                  <div>
                    <span className="metric-label">Rel Vol (20D) · Liqd</span>
                    <strong className="metric-value">
                      {tech.vol_ratio20.toFixed(2)}× ·{" "}
                      {tvCr != null ? `₹${tvCr.toFixed(1)} Cr` : "—"}
                    </strong>
                  </div>
                </div>

                {candleInfo && candleInfo.patterns.length > 0 && (
                  <div className="tech-patterns-list">
                    {candleInfo.patterns.map((pat) => (
                      <div key={pat.id} className="tech-pattern-item">
                        <span className={`pat-bias ${pat.bias}`}>
                          {pat.kanji} {pat.name} ({pat.bias.toUpperCase()})
                        </span>
                        <span className="desk-sub">{pat.note}</span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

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
          </div>

          <div className="dossier-rail">
            <XiezhiConfidenceCard stock={stock} xiezhiBundle={xiezhiBundle} />

            <SignalDecompositionCard
              stock={stock}
              rank={rank}
              totalStocks={totalStocks}
              candleInfo={candleInfo}
              calibration={calibration}
            />

            <StockTrackRecordCard
              symbol={stock.symbol}
              activeModelId={activeModelId}
              activeModelLabel={modelLabel}
              rows={stockHistoryRows}
            />
          </div>
        </div>
    </article>
  );
}
