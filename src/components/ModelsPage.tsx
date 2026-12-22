import { useEffect } from "react";
import { formatUpdatedAt } from "../api";
import type { ScorecardBundle, ScorecardWindow } from "../types";

interface ModelsPageProps {
  scorecard: ScorecardBundle | null;
  onBack: () => void;
  onOpenScorecard: () => void;
}

interface ModelSpec {
  id: string;
  title: string;
  subtitle: string;
  family: string;
  horizon: string;
  status: "active" | "retired";
  summary: string;
  howItWorks: string[];
  bestUse: string;
}

const ACTIVE_MODELS: ModelSpec[] = [
  {
    id: "consensus",
    title: "Causal IC-Weighted Consensus",
    subtitle: "Gated Multi-Model Ensemble",
    family: "Cross-Sectional Rank Blend + Quantile Calibration",
    horizon: "5D Reference",
    status: "active",
    summary:
      "Combines eligible models weighted dynamically by their settled out-of-sample Spearman Rank IC strictly prior to the signal date. Any weak or negative-IC model is automatically assigned 0% weight.",
    howItWorks: [
      "Admits only models with ≥ 5 settled sessions (settle_date < signal date), mean Rank IC ≥ +0.02, and t-stat ≥ +1.5.",
      "Converts each eligible model's calls into cross-sectional percentile ranks (removing horizon scale distortion between 3D and 5D models).",
      "Projects blended ranks back onto the empirical 5-day return distribution and tracks directional agreement across voting models.",
    ],
    bestUse: "Primary starting signal for ranking the Nifty 500 cross-section with built-in model pruning.",
  },
  {
    id: "lgbm-5d",
    title: "LGBM 5D Ranker",
    subtitle: "Purged Cross-Sectional Gradient Boosting",
    family: "Tabular GBDT · Multi-Factor Cross-Section",
    horizon: "5 Trading Days",
    status: "active",
    summary:
      "Trained daily with zero look-ahead across ~10 years of NSE constituent panels to rank expected 5-day relative performance using momentum, mean-reversion, volatility, and sector strength features.",
    howItWorks: [
      "Strictly purges training labels inside [T − 5 .. T] before scoring date T so no forward return ever leaks into training.",
      "Ingests relative returns (1d to 12m-1m), excess vs market, leave-one-out sector relative strength, RSI/MACD/Bollinger, ATR(14)%, and cross-sectional ranks.",
      "Applies causal raw-score EMA smoothing (α = 0.50) and scales predicted dispersion using each stock's trailing ATR(14)%.",
    ],
    bestUse: "Strongest historical cross-sectional ranker across broad Nifty 500 market regimes.",
  },
  {
    id: "lgbm-3d",
    title: "LGBM 3D Ranker",
    subtitle: "Short-Swing Gradient Boosting",
    family: "Tabular GBDT · Multi-Factor Cross-Section",
    horizon: "3 Trading Days",
    status: "active",
    summary:
      "Companion short-horizon LightGBM ranker purged with a 3-day gap. Captures faster 3-day swing rotations and pairs with LGBM-5D inside Consensus after percentile rank normalization.",
    howItWorks: [
      "Purges training targets cleanly at T − 3 prior to inference date T.",
      "Shares the causal cross-sectional technical and sector relative-strength feature panel with LGBM-5D.",
      "Calibrates output bands cleanly over T+1..T+3 trading sessions around trailing volatility.",
    ],
    bestUse: "Shorter 3-session swing timing and confirming fast multi-day momentum shifts.",
  },
  {
    id: "chronos-3-small",
    title: "Chronos-3 Small",
    subtitle: "amazon/chronos-3-small · 156M Parameters",
    family: "Direct Patch Quantile Foundation Model",
    horizon: "5 Trading Days",
    status: "active",
    summary:
      "Amazon's 156M-parameter Chronos-3 pretrained time-series foundation model predicting p10, p50 (median), and p90 price envelopes over 512 trading days of history using same-date cross-learning.",
    howItWorks: [
      "Uses cross_learning=True across stocks on the same market date so peers inform relative structure instead of predicting in isolation.",
      "Predicts future quantiles directly per patch (avoiding autoregressive compounding noise) with arcsinh scaling for heavy-tailed price series.",
      "Ranked highest among tested foundation models in walk-forward 2026 OOS Nifty 50 testing (best Rank IC, ICIR, hit rate, and MAE).",
    ],
    bestUse: "Independent deep-learning price-trajectory signal with probabilistic p10–p90 risk bounds.",
  },
  {
    id: "chronos-3-base",
    title: "Chronos-3 Base",
    subtitle: "amazon/chronos-3-base · 473M Parameters",
    family: "Direct Patch Quantile Foundation Model",
    horizon: "5 Trading Days",
    status: "active",
    summary:
      "Higher-capacity 473M-parameter Chronos-3 checkpoint run alongside Chronos-3 Small with strict same-date cross-learning across the NSE universe.",
    howItWorks: [
      "Processes 512 historical daily closes per stock on dual T4 GPUs with cross_learning=True isolated strictly within the active trading date.",
      "Outputs calibrated p10/p50/p90 bands that tighten risk sizing and provide a second deep-learning perspective alongside LGBM rankers.",
    ],
    bestUse: "Secondary deep-learning confirmation and long/short top-minus-bottom spread consistency.",
  },
];

const RETIRED_MODELS = [
  {
    id: "kronos-base",
    name: "Kronos Base (NeoQuasar/Kronos-base)",
    status: "Retired from daily runs",
    reason:
      "Zero-shot discrete OHLC token sampler showed negative live Nifty 500 Rank IC (-0.0485, t = -3.07 across 20 settled dates), over-predicted ±15% outliers during trends, received 0% Consensus weight from the causal gate, and consumed ~80% of daily GPU runtime.",
  },
  {
    id: "chronos-2 / chronos-bolt",
    name: "Chronos-2 & Chronos-Bolt",
    status: "Replaced by Chronos-3",
    reason:
      "Univariate predecessors without Chronos-3 same-date cross-learning. Outperformed cleanly in 2026 walk-forward benchmarks by Chronos-3 Small and Chronos-3 Base on Rank IC, hit rate, and MAE.",
  },
  {
    id: "fintext / chronos-3-large",
    name: "FinText (Equity-Only Chronos-1) & Chronos-3 Large",
    status: "Evaluated & rejected in OOS lab",
    reason:
      "Evaluated in isolated 1,200-window 2026 OOS tests: univariate equity-return Chronos-1 variants (FinText) scored negative Rank IC (-0.008 to -0.040), and Chronos-3 Small already outperformed larger variants at ~3× faster speed.",
  },
];

function liveStatsFor(
  scorecard: ScorecardBundle | null,
  id: string
): { label: string; win: ScorecardWindow } | null {
  const m = scorecard?.models?.[id];
  if (!m) return null;
  if (m.windows["90d"] && m.windows["90d"].n_dates > 0) {
    return { label: "90D", win: m.windows["90d"] };
  }
  if (m.windows.all && m.windows.all.n_dates > 0) {
    return { label: "ALL", win: m.windows.all };
  }
  return null;
}

export function ModelsPage({ scorecard, onBack, onOpenScorecard }: ModelsPageProps) {
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onBack();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onBack]);

  return (
    <article className="dossier-page models-page" aria-labelledby="models-page-title">
      <div className="dossier-nav">
        <button type="button" className="dossier-back-btn" onClick={onBack}>
          ← Ledger
        </button>
        <div className="models-nav-right">
          <span className="sheet-folio">ARCHITECTURE · CAUSAL PIPELINE</span>
          <button
            type="button"
            className="dossier-back-btn"
            onClick={onOpenScorecard}
          >
            Scorecard →
          </button>
        </div>
      </div>

      <header className="scorecard-head">
        <div>
          <h2 id="models-page-title" className="scorecard-title">
            How the Forecast Models Work
          </h2>
          <p className="scorecard-sub">
            Every model in <em>baize</em> runs strictly causally after NSE close using only
            bars on or before the edition date — no future leakage, and every forecast is
            archived and graded at exact T+3D and T+5D settlements.
          </p>
        </div>
      </header>

      <section className="models-principles" aria-label="Zero-lookahead rules">
        <div className="principle-card">
          <span className="kicker">Zero Look-Ahead</span>
          <strong>Causal Date Cutoff</strong>
          <p>
            OHLCV candles, cross-sectional ranks, and technical indicators are sliced at{" "}
            <code>date ≤ T</code>. LGBM targets are purged by horizon (<code>T − h</code>).
          </p>
        </div>
        <div className="principle-card">
          <span className="kicker">Cross-Sectional</span>
          <strong>Same-Day Context</strong>
          <p>
            Both LGBM rankers and Chronos-3 compare all ~500 Nifty stocks on the same market
            date together so common market noise is separated from relative strength.
          </p>
        </div>
        <div className="principle-card">
          <span className="kicker">Empirical Gate</span>
          <strong>Self-Pruning Consensus</strong>
          <p>
            Only models proving positive out-of-sample Rank IC (<code>≥ 0.02</code>,{" "}
            <code>t ≥ 1.5</code> over <code>≥ 5</code> settled dates) vote in Consensus.
          </p>
        </div>
      </section>

      <section className="models-section" aria-labelledby="active-models-heading">
        <div className="scorecard-section-head">
          <div>
            <h3 id="active-models-heading" className="scorecard-section-title">
              Active Screener Cohort
            </h3>
            <p className="scorecard-sub">
              Cross-sectional gradient boosting paired with Chronos-3 direct quantile
              foundation models.
            </p>
          </div>
        </div>

        <div className="models-grid">
          {ACTIVE_MODELS.map((spec) => {
            const live = liveStatsFor(scorecard, spec.id);
            const ic = live?.win.mean_rank_ic;
            const icTone = ic !== null && ic !== undefined ? (ic >= 0 ? "text-bull" : "text-bear") : "";
            return (
              <article key={spec.id} className="model-doc-card">
                <div className="model-doc-head">
                  <div>
                    <span className="kicker">{spec.family}</span>
                    <h4 className="model-doc-title">{spec.title}</h4>
                    <span className="model-doc-sub">{spec.subtitle}</span>
                  </div>
                  <span className="model-horizon-pill">{spec.horizon}</span>
                </div>

                <p className="model-doc-summary">{spec.summary}</p>

                <ul className="model-doc-list">
                  {spec.howItWorks.map((pt, i) => (
                    <li key={i}>{pt}</li>
                  ))}
                </ul>

                <div className="model-doc-foot">
                  <span className="model-best-use">
                    <strong>Best for:</strong> {spec.bestUse}
                  </span>
                  {live && (
                    <div className="model-live-strip" aria-label={`Settled ${live.label} stats`}>
                      <span>
                        {live.label} ({live.win.n_dates}d)
                      </span>
                      <span className={icTone}>
                        IC{" "}
                        {ic !== null && ic !== undefined
                          ? `${ic >= 0 ? "+" : ""}${ic.toFixed(3)}`
                          : "—"}
                      </span>
                      <span>
                        Hit{" "}
                        {live.win.hit_rate_pct !== null
                          ? `${live.win.hit_rate_pct.toFixed(1)}%`
                          : "—"}
                      </span>
                      <span>
                        MAE{" "}
                        {live.win.mae_pct !== null ? `${live.win.mae_pct.toFixed(2)}%` : "—"}
                      </span>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="models-section" aria-labelledby="glossary-heading">
        <div className="scorecard-section-head">
          <div>
            <h3 id="glossary-heading" className="scorecard-section-title">
              Reading Forecasts &amp; Scorecard Metrics
            </h3>
            <p className="scorecard-sub">
              What the numbers mean — and why small positive Rank IC compounds across 500
              stocks.
            </p>
          </div>
        </div>

        <div className="glossary-grid">
          <div className="glossary-item">
            <strong>Spearman Rank IC &amp; t-stat</strong>
            <p>
              Measures whether stocks ranked higher by a model actually outperformed lower-ranked
              peers over T+3D/T+5D. On noisy short-horizon equities, Rank IC of{" "}
              <code>+0.03</code> to <code>+0.12</code> with <code>t ≥ 2.0</code> represents
              meaningful statistical skill; negative IC signals anti-predictive drift.
            </p>
          </div>
          <div className="glossary-item">
            <strong>p10 / p50 / p90 Quantile Bands</strong>
            <p>
              <code>p50</code> is the median path (used for Predicted Return %), while{" "}
              <code>p10</code> and <code>p90</code> estimate the lower 10% and upper 90%
              volatility cone. Wide bands reflect higher stock ATR risk, not certainty.
            </p>
          </div>
          <div className="glossary-item">
            <strong>Top−Bot Spread &amp; vs Univ</strong>
            <p>
              Compares equal-weight returns of the top-ranked decile against the bottom-ranked
              stocks (<em>Spread</em>) and against the overall universe mean (<em>vs Univ</em>)
              so market beta does not disguise stock-selection performance.
            </p>
          </div>
          <div className="glossary-item">
            <strong>4-Pillar Confluence</strong>
            <p>
              Cross-checks Consensus forecast direction against EMA trend alignment,{" "}
              <code>≥ 1.5×</code> relative volume, and classical Japanese candlestick confirmation
              before flagging <em>Aligned Bullish</em> or <em>Signal Conflict</em>.
            </p>
          </div>
        </div>
      </section>

      <section className="models-section" aria-labelledby="retired-models-heading">
        <div className="scorecard-section-head">
          <div>
            <h3 id="retired-models-heading" className="scorecard-section-title">
              Retired &amp; Replaced Models
            </h3>
            <p className="scorecard-sub">
              Older archives retain these model columns in historical tables for transparency;
              none run in the daily pipeline or vote in Consensus.
            </p>
          </div>
        </div>

        <div className="retired-list">
          {RETIRED_MODELS.map((item) => {
            const live = liveStatsFor(scorecard, item.id);
            return (
              <div key={item.id} className="retired-row">
                <div className="retired-head">
                  <strong>{item.name}</strong>
                  <span className="retired-badge">{item.status}</span>
                </div>
                <p>{item.reason}</p>
                {live && live.win.mean_rank_ic !== null && (
                  <small className="muted-val">
                    Archived scorecard ({live.win.n_dates}d settled): Rank IC{" "}
                    {`${live.win.mean_rank_ic >= 0 ? "+" : ""}${live.win.mean_rank_ic.toFixed(4)}`} · Hit{" "}
                    {live.win.hit_rate_pct?.toFixed(1)}% · MAE {live.win.mae_pct?.toFixed(2)}%
                  </small>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <p className="scorecard-footnote">
        Research tool for educational analysis of NSE Nifty 500 equities — not investment
        advice.
        {scorecard?.generated_at_utc
          ? ` Scorecard snapshot updated ${formatUpdatedAt(scorecard.generated_at_utc)} IST.`
          : ""}
      </p>
    </article>
  );
}
