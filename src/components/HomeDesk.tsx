import { useMemo } from "react";
import { formatINR, formatPct } from "../api";
import type {
  MarketRegime,
  ModelMeta,
  ScorecardBundle,
  ScreenIndex,
  ScreenPayload,
  StockPrediction,
} from "../types";
import type { CandlestickBundle } from "../v3/types";

interface HomeDeskProps {
  indexData: ScreenIndex | null;
  payload: ScreenPayload;
  candlesData: CandlestickBundle | null;
  scorecard: ScorecardBundle | null;
  activeModelId: string;
  onSelectModel: (id: string) => void;
  onOpenStock: (symbol: string) => void;
  onOpenScorecard: () => void;
}

interface ConfluenceLeader {
  stock: StockPrediction;
  patternName: string;
  kanji: string;
  bias: "bullish" | "bearish";
}

export function HomeDesk({
  indexData,
  payload,
  candlesData,
  scorecard,
  activeModelId,
  onSelectModel,
  onOpenStock,
  onOpenScorecard,
}: HomeDeskProps) {
  const regime: MarketRegime | undefined = indexData?.regime;
  const models: ModelMeta[] = indexData?.models ?? [];
  const weights =
    payload.calibration?.weights ?? indexData?.consensus_calibration?.weights ?? {};

  const topPatterns = useMemo(() => {
    if (!candlesData?.summary?.pattern_counts) return [];
    return Object.entries(candlesData.summary.pattern_counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [candlesData]);

  const confluenceLeaders = useMemo<ConfluenceLeader[]>(() => {
    if (!candlesData?.stocks) return [];
    const aligned: ConfluenceLeader[] = [];
    for (const s of payload.results) {
      const entry = candlesData.stocks[s.symbol];
      if (!entry || entry.patterns.length === 0) continue;
      if (entry.dominant_bias === "bullish" && s.pred_return_pct > 0) {
        aligned.push({
          stock: s,
          patternName: entry.patterns[0].name,
          kanji: entry.patterns[0].kanji,
          bias: "bullish",
        });
      } else if (entry.dominant_bias === "bearish" && s.pred_return_pct < 0) {
        aligned.push({
          stock: s,
          patternName: entry.patterns[0].name,
          kanji: entry.patterns[0].kanji,
          bias: "bearish",
        });
      }
    }
    return aligned
      .sort((a, b) => Math.abs(b.stock.pred_return_pct) - Math.abs(a.stock.pred_return_pct))
      .slice(0, 6);
  }, [candlesData, payload.results]);

  const scModel =
    scorecard?.models?.[activeModelId] ??
    (scorecard?.models ? Object.values(scorecard.models)[0] : undefined);
  const scWin = scModel?.windows["30d"] ?? scModel?.windows.all ?? null;
  const scWinLabel = scModel?.windows["30d"] ? "30d" : "All";
  const confWin = scorecard?.confluence?.windows?.all ?? scorecard?.confluence ?? null;

  const volumeSurges = useMemo(() => {
    if (!candlesData?.stocks) return [];
    return payload.results
      .map((s) => ({
        stock: s,
        tech: candlesData.stocks[s.symbol]?.technicals,
      }))
      .filter((x) => x.tech && x.tech.vol_ratio20 >= 1.25)
      .sort((a, b) => (b.tech?.vol_ratio20 ?? 0) - (a.tech?.vol_ratio20 ?? 0))
      .slice(0, 5);
  }, [candlesData, payload.results]);

  const extremes = useMemo(() => {
    if (!candlesData?.stocks) return { oversold: [], strongAdx: [] };
    const withTech = payload.results
      .map((s) => ({
        stock: s,
        tech: candlesData.stocks[s.symbol]?.technicals,
      }))
      .filter((x) => x.tech);
    const oversold = [...withTech]
      .filter((x) => typeof x.tech?.rsi14 === "number")
      .sort((a, b) => (a.tech?.rsi14 ?? 99) - (b.tech?.rsi14 ?? 99))
      .slice(0, 4);
    const strongAdx = [...withTech]
      .filter((x) => typeof x.tech?.adx14 === "number")
      .sort((a, b) => (b.tech?.adx14 ?? 0) - (a.tech?.adx14 ?? 0))
      .slice(0, 4);
    return { oversold, strongAdx };
  }, [candlesData, payload.results]);

  return (
    <aside className="home-rail" aria-label="Editorial analysis desk">
      {regime && (
        <section className="desk-card">
          <div className="desk-head">
            <span className="kicker">Index &amp; Market Internals</span>
            <span className="desk-meta">Score {regime.score}</span>
          </div>
          <div className="desk-stats-grid">
            <div>
              <span className="metric-label">Nifty 50</span>
              <strong className="desk-stat">{formatINR(regime.nifty50.close)}</strong>
              <span className="desk-sub">
                {formatPct(regime.nifty50.vs_ema50_pct)} vs EMA50
              </span>
            </div>
            <div>
              <span className="metric-label">200D Trend</span>
              <strong
                className={`desk-stat ${
                  regime.nifty50.vs_ema200_pct >= 0 ? "text-bull" : "text-bear"
                }`}
              >
                {formatPct(regime.nifty50.vs_ema200_pct)}
              </strong>
              <span className="desk-sub">EMA200 {formatINR(regime.nifty50.ema200)}</span>
            </div>
            <div>
              <span className="metric-label">Breadth &gt; EMA50</span>
              <strong className="desk-stat">{regime.breadth.pct_above_ema50.toFixed(0)}%</strong>
              <span className="desk-sub">
                {regime.breadth.pct_advancing.toFixed(0)}% advancing today
              </span>
            </div>
            <div>
              <span className="metric-label">Volatility (ATR20)</span>
              <strong className="desk-stat">{regime.volatility.median_atr20_pct.toFixed(2)}%</strong>
              <span className="desk-sub">{regime.volatility.label} regime</span>
            </div>
          </div>
        </section>
      )}

      {models.length > 0 && (
        <section className="desk-card">
          <div className="desk-head">
            <span className="kicker">Oracle Matrix · Tap to Switch</span>
            <span className="desk-meta">{models.length} models</span>
          </div>
          <div className="desk-table-wrap">
            <table className="desk-table">
              <thead>
                <tr>
                  <th>Oracle</th>
                  <th className="num">Mean 5D</th>
                  <th className="num">Bull / Bear</th>
                  <th className="num">Wt</th>
                </tr>
              </thead>
              <tbody>
                {indexData?.consensus_summary && (
                  <tr
                    className={activeModelId === "consensus" ? "active-row" : ""}
                    onClick={() => onSelectModel("consensus")}
                  >
                    <td>
                      <strong>Consensus</strong>
                    </td>
                    <td
                      className={`num ${
                        indexData.consensus_summary.avg_pred_return_pct >= 0
                          ? "text-bull"
                          : "text-bear"
                      }`}
                    >
                      {formatPct(indexData.consensus_summary.avg_pred_return_pct)}
                    </td>
                    <td className="num">
                      {indexData.consensus_summary.bullish_count} /{" "}
                      {indexData.consensus_summary.bearish_count}
                    </td>
                    <td className="num muted">Blend</td>
                  </tr>
                )}
                {models.map((m) => {
                  const w = weights[m.id];
                  return (
                    <tr
                      key={m.id}
                      className={activeModelId === m.id ? "active-row" : ""}
                      onClick={() => onSelectModel(m.id)}
                    >
                      <td>{m.label}</td>
                      <td
                        className={`num ${
                          m.summary.avg_pred_return_pct >= 0 ? "text-bull" : "text-bear"
                        }`}
                      >
                        {formatPct(m.summary.avg_pred_return_pct)}
                      </td>
                      <td className="num">
                        {m.summary.bullish_count} / {m.summary.bearish_count}
                      </td>
                      <td className="num muted">
                        {typeof w === "number" ? `${(w * 100).toFixed(0)}%` : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {candlesData && (
        <section className="desk-card">
          <div className="desk-head">
            <span className="kicker">Candlestick Confluence</span>
            <a className="desk-link" href="/baize/v3/">
              Visual V3 →
            </a>
          </div>
          <p className="desk-summary-line">
            <strong>{candlesData.summary.with_patterns}</strong> patterns across{" "}
            {candlesData.summary.total_stocks} issues:{" "}
            <span className="text-bull">{candlesData.summary.bullish_patterns} bullish</span> ·{" "}
            <span className="text-bear">{candlesData.summary.bearish_patterns} bearish</span>
          </p>

          {topPatterns.length > 0 && (
            <div className="pattern-chips">
              {topPatterns.map(([name, count]) => (
                <span className="pattern-chip" key={name}>
                  {name} <strong>{count}</strong>
                </span>
              ))}
            </div>
          )}

          {confluenceLeaders.length > 0 && (
            <div className="desk-leaders">
              <span className="kicker" style={{ marginTop: 10 }}>
                Model × Candle Aligned Leaders
              </span>
              {confluenceLeaders.map(({ stock, patternName, kanji, bias }) => (
                <button
                  key={stock.symbol}
                  type="button"
                  className="mover-row"
                  onClick={() => onOpenStock(stock.symbol)}
                >
                  <span>
                    <span className="mover-sym">{stock.symbol}</span>{" "}
                    <span className="desk-sub">
                      {kanji} {patternName}
                    </span>
                  </span>
                  <span
                    className={`mover-val ${
                      bias === "bullish" ? "text-bull" : "text-bear"
                    }`}
                  >
                    {formatPct(stock.pred_return_pct)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {scorecard && scModel && scWin && (
        <section className="desk-card">
          <div className="desk-head">
            <span className="kicker">
              Out-of-Sample Track Record ({scWinLabel})
            </span>
            <button type="button" className="desk-link-btn" onClick={onOpenScorecard}>
              Full Scorecard →
            </button>
          </div>
          <div className="desk-stats-grid">
            <div>
              <span className="metric-label">Settled Cohorts</span>
              <strong className="desk-stat">{scorecard.settled_dates_count}</strong>
              <span className="desk-sub">{scModel.label}</span>
            </div>
            <div>
              <span className="metric-label">Mean Rank IC</span>
              <strong className="desk-stat">
                {scWin.mean_rank_ic !== null ? scWin.mean_rank_ic.toFixed(3) : "—"}
              </strong>
              <span className="desk-sub">
                t = {scWin.ic_t !== null ? scWin.ic_t.toFixed(2) : "—"}
              </span>
            </div>
            <div>
              <span className="metric-label">Direction Hit Rate</span>
              <strong className="desk-stat">
                {scWin.hit_rate_pct !== null ? `${scWin.hit_rate_pct.toFixed(1)}%` : "—"}
              </strong>
              <span className="desk-sub">
                Top-K spread{" "}
                {scWin.spread_pct !== null ? formatPct(scWin.spread_pct) : "—"}
              </span>
            </div>
            {confWin && (
              <div>
                <span className="metric-label">Aligned Spread</span>
                <strong
                  className={`desk-stat ${
                    (confWin.aligned_spread_pct ?? 0) >= 0 ? "text-bull" : "text-bear"
                  }`}
                >
                  {confWin.aligned_spread_pct !== null
                    ? formatPct(confWin.aligned_spread_pct)
                    : "—"}
                </strong>
                <span className="desk-sub">{confWin.n_dates} settled dates</span>
              </div>
            )}
          </div>
        </section>
      )}

      {volumeSurges.length > 0 && (
        <section className="desk-card desktop-only">
          <div className="desk-head">
            <span className="kicker">Volume Surges (vs 20D Avg)</span>
            <span className="desk-meta">Liquidity Scanner</span>
          </div>
          {volumeSurges.map(({ stock, tech }) => (
            <button
              key={stock.symbol}
              type="button"
              className="mover-row"
              onClick={() => onOpenStock(stock.symbol)}
            >
              <span>
                <span className="mover-sym">{stock.symbol}</span>{" "}
                <span className="desk-sub">
                  {tech?.vol_ratio20.toFixed(1)}× vol
                  {typeof tech?.ret_1d_pct === "number"
                    ? ` · 1D ${formatPct(tech.ret_1d_pct)}`
                    : ""}
                </span>
              </span>
              <span
                className={`mover-val ${
                  stock.pred_return_pct >= 0 ? "text-bull" : "text-bear"
                }`}
              >
                {formatPct(stock.pred_return_pct)}
              </span>
            </button>
          ))}
        </section>
      )}

      {(extremes.oversold.length > 0 || extremes.strongAdx.length > 0) && (
        <section className="desk-card desktop-only">
          <div className="desk-head">
            <span className="kicker">Factor Extremes · RSI &amp; Trend</span>
            <span className="desk-meta">PC Desk</span>
          </div>
          <div className="desk-extremes-grid">
            <div>
              <span className="metric-label">Lowest RSI (14)</span>
              {extremes.oversold.map(({ stock, tech }) => (
                <button
                  key={stock.symbol}
                  type="button"
                  className="mover-row"
                  onClick={() => onOpenStock(stock.symbol)}
                >
                  <span className="mover-sym">{stock.symbol}</span>
                  <span className="mover-val">
                    {tech?.rsi14?.toFixed(0)}{" "}
                    <span className={stock.pred_return_pct >= 0 ? "text-bull" : "text-bear"}>
                      ({formatPct(stock.pred_return_pct)})
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <div>
              <span className="metric-label">Strongest ADX (14)</span>
              {extremes.strongAdx.map(({ stock, tech }) => (
                <button
                  key={stock.symbol}
                  type="button"
                  className="mover-row"
                  onClick={() => onOpenStock(stock.symbol)}
                >
                  <span className="mover-sym">{stock.symbol}</span>
                  <span className="mover-val">
                    {tech?.adx14?.toFixed(0)}{" "}
                    <span className={stock.pred_return_pct >= 0 ? "text-bull" : "text-bear"}>
                      ({formatPct(stock.pred_return_pct)})
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}
    </aside>
  );
}
