import { useEffect, useRef, useState } from "react";
import { formatINR, formatPct, formatShortDate, getStockTurnoverCr } from "../api";
import { SignalDecompositionCard } from "../components/SignalDecompositionCard";
import type { ModelComparisonRow } from "../components/StockSheet";
import { StockTrackRecordCard } from "../components/StockTrackRecordCard";
import { XiezhiConfidenceCard } from "../components/XiezhiConfidenceCard";
import type {
  ConsensusCalibration,
  ModelType,
  StockHistoryRow,
  StockPrediction,
  XiezhiSnapshotBundle,
} from "../types";
import { CombinedChart } from "./CombinedChart";
import { evaluateConfirmation } from "./confirmation";
import type { CandlestickEntry } from "./types";

const MARKERS_KEY = "baize:chart-markers:v1";

function loadMarkersPref(): boolean {
  try {
    const raw = localStorage.getItem(MARKERS_KEY);
    return raw === null ? true : raw === "1";
  } catch {
    return true;
  }
}

interface V3PageProps {
  stock: StockPrediction;
  candleInfo: CandlestickEntry | null;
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
  onOpenGuide: (patternId?: string) => void;
  onToggleWatch: (symbol: string) => void;
  onSelectModel: (modelId: string) => void;
  onBack: () => void;
}

export function V3StockPage({
  stock,
  candleInfo,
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
  onOpenGuide,
  onToggleWatch,
  onSelectModel,
  onBack,
}: V3PageProps) {
  const [showMarkers, setShowMarkers] = useState<boolean>(loadMarkersPref);
  const [selectedPatternId, setSelectedPatternId] = useState<string | null>(null);
  const chartSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    setSelectedPatternId(null);
  }, [stock.symbol]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onBack();
      if (e.key === "ArrowLeft" && prevSymbol) onNavigateSymbol(prevSymbol);
      if (e.key === "ArrowRight" && nextSymbol) onNavigateSymbol(nextSymbol);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack, prevSymbol, nextSymbol, onNavigateSymbol]);

  const toggleMarkers = () => {
    setShowMarkers((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MARKERS_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  const isBull = stock.pred_return_pct >= 0;
  const highMax = Math.max(...stock.forecast.map((d) => d.high));
  const lowMin = Math.min(...stock.forecast.map((d) => d.low));
  const tech = candleInfo?.technicals;
  const tvCr = getStockTurnoverCr(stock, candleInfo ?? undefined);
  const patterns = candleInfo?.patterns ?? [];
  const activePattern =
    (selectedPatternId ? patterns.find((p) => p.id === selectedPatternId) : null) ??
    patterns[0] ??
    null;
  const confirmation =
    activePattern && tech && candleInfo
      ? evaluateConfirmation(activePattern, candleInfo.recent_candles, tech)
      : null;

  const focusPatternOnChart = (patternId: string) => {
    setSelectedPatternId(patternId);
    if (!showMarkers) {
      setShowMarkers(true);
      try {
        localStorage.setItem(MARKERS_KEY, "1");
      } catch {
        // ignore
      }
    }
    const el = chartSectionRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      if (rect.top < 0 || rect.top > window.innerHeight * 0.65) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  };

  return (
    <article className="dossier-page" aria-labelledby="dossier-title">
      <div className="dossier-nav">
        <button type="button" className="dossier-back-btn" onClick={onBack}>
          ← Ledger
        </button>

        <div className="dossier-pager">
          <button
            type="button"
            className="sheet-action-btn"
            disabled={!prevSymbol}
            onClick={() => prevSymbol && onNavigateSymbol(prevSymbol)}
            title={prevSymbol ? `Previous: ${prevSymbol}` : "No previous issue"}
          >
            ‹ {prevSymbol ?? "PREV"}
          </button>
          <button
            type="button"
            className="sheet-action-btn"
            disabled={!nextSymbol}
            onClick={() => nextSymbol && onNavigateSymbol(nextSymbol)}
            title={nextSymbol ? `Next: ${nextSymbol}` : "No next issue"}
          >
            {nextSymbol ?? "NEXT"} ›
          </button>
        </div>
      </div>

      <div className="dossier-folio-row">
        <span className="sheet-folio">
          ISSUE {rank ? String(rank).padStart(2, "0") : "—"} ·{" "}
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
          <h2 id="dossier-title">{stock.symbol}</h2>
          <p className="sheet-company">{stock.name}</p>
        </div>
        <div className={`sheet-return ${isBull ? "text-bull" : "text-bear"}`}>
          {formatPct(stock.pred_return_pct)}
          <span>{modelLabel} 5-day</span>
        </div>
      </header>

      <section className="dossier-metrics">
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
            {modelType === "quantile" ? "p10 – p90 Band" : "Projected Range"}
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
      </section>

      <div className="dossier-grid">
        <div className="dossier-primary">
          <section ref={chartSectionRef} className="dossier-block chart-section">
        <div className="chart-section-head">
          <span>
            CANDLES + VOLUME → {modelLabel.toUpperCase()}
            {showMarkers && activePattern ? ` · ${activePattern.name.toUpperCase()}` : ""}
          </span>
          <button
            type="button"
            className={`marker-toggle ${showMarkers ? "on" : ""}`}
            onClick={toggleMarkers}
            title="Toggle candlestick pattern marker (saved in browser)"
          >
            MARKERS: {showMarkers ? "ON" : "OFF"}
          </button>
        </div>
        <CombinedChart
          stock={stock}
          actualCandles={candleInfo?.recent_candles ?? []}
          modelType={modelType}
          showMarkers={showMarkers}
          primaryPattern={activePattern}
        />
      </section>

      {/* Confirmation Checklist for Selected / Primary Pattern */}
      {activePattern && confirmation && (
        <section className="dossier-block confirm-card">
          <div className="confirm-head">
            <span className="kicker">
              Confirmation Check · {activePattern.name}
            </span>
            <span className={`conv-stamp conv-${confirmation.convictionLabel.toLowerCase()}`}>
              {confirmation.convictionLabel} CONVICTION
            </span>
          </div>
          <div className="confirm-grid">
            <div className="confirm-cell">
              <span className="confirm-label">01 · Trend</span>
              <strong className={confirmation.trendStatus === "aligned" ? "text-bull" : ""}>
                {confirmation.trendLabel}
              </strong>
            </div>
            <div className="confirm-cell">
              <span className="confirm-label">02 · Volume</span>
              <strong
                className={
                  confirmation.volumeStatus === "confirmed"
                    ? "text-bull"
                    : confirmation.volumeStatus === "weak"
                      ? "text-bear"
                      : ""
                }
              >
                {confirmation.volumeLabel}
              </strong>
            </div>
            <div className="confirm-cell confirm-cell-wide">
              <span className="confirm-label">03 · Next Session Trigger</span>
              <strong>{confirmation.nextCloseRule}</strong>
            </div>
          </div>
          {confirmation.priorDayCheck && (
            <p className="confirm-note">✓ {confirmation.priorDayCheck}</p>
          )}
        </section>
      )}

      {patterns.length > 0 && (
        <section className="dossier-block nison-box">
          <div className="section-head-row">
            <span className="kicker">
              Candlestick Readings · TA-Lib (61) · Tap a pattern to locate on chart
            </span>
            <button
              type="button"
              className="guide-inline-link"
              onClick={() => onOpenGuide(activePattern?.id)}
            >
              Field Guide →
            </button>
          </div>
          {patterns.map((p) => {
            const isSelected = activePattern?.id === p.id && showMarkers;
            return (
              <div
                key={p.id}
                className={`nison-item clickable bias-${p.bias} ${isSelected ? "selected" : ""}`}
                onClick={() => focusPatternOnChart(p.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    focusPatternOnChart(p.id);
                  }
                }}
              >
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
                <div className="nison-item-actions">
                  <span className={`nison-chart-pill ${isSelected ? "active" : ""}`}>
                    {isSelected
                      ? `ON CHART · ${p.candles}D`
                      : `SHOW ON CHART · ${p.candles}D`}
                  </span>
                  <button
                    type="button"
                    className="learn-link"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenGuide(p.id);
                    }}
                  >
                    Learn how to confirm {p.name} →
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {tech && (
        <section className="dossier-block">
          <span className="kicker">Technical Context</span>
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
        </section>
      )}

          <section className="dossier-block">
            <span className="kicker">Daily Forecast Schedule</span>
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
                  ) : (
                    <tr>
                      <th>Date</th>
                      <th>{modelType === "quantile" ? "p10" : "Low"}</th>
                      <th>{modelType === "quantile" ? "Median" : "Mean"}</th>
                      <th>{modelType === "quantile" ? "p90" : "High"}</th>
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

          {comparisonRows.length > 1 && (
            <section className="dossier-block compare-strip">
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
            </section>
          )}
        </div>
      </div>
    </article>
  );
}
