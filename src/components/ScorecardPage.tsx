import { useEffect, useState } from "react";
import { formatPct, formatShortDate, formatUpdatedAt } from "../api";
import type { ConfluenceCohortName, ScorecardBundle, ScorecardWindow } from "../types";

type WindowKey = "30d" | "90d" | "all";

interface ScorecardPageProps {
  scorecard: ScorecardBundle | null;
  onBack: () => void;
}

function fmtIc(w: ScorecardWindow | null): string {
  if (!w || w.mean_rank_ic === null) return "—";
  const sign = w.mean_rank_ic > 0 ? "+" : "";
  const tStr = w.ic_t !== null ? ` (${w.ic_t > 0 ? "+" : ""}${w.ic_t.toFixed(1)})` : "";
  return `${sign}${w.mean_rank_ic.toFixed(3)}${tStr}`;
}

function fmtOptPct(val: number | null | undefined, signed = false): string {
  if (val === null || val === undefined) return "—";
  return signed ? formatPct(val) : `${val.toFixed(1)}%`;
}

const COHORT_ORDER: Array<{
  key: ConfluenceCohortName;
  label: string;
  tone: string;
}> = [
  { key: "ALIGNED BULLISH", label: "Aligned Bullish", tone: "text-bull" },
  { key: "SINGLE / UNCONFIRMED", label: "Single / Unconfirmed", tone: "" },
  { key: "SIGNAL CONFLICT", label: "Signal Conflict", tone: "text-conflict" },
  { key: "ALIGNED BEARISH", label: "Aligned Bearish", tone: "text-bear" },
];

export function ScorecardPage({ scorecard, onBack }: ScorecardPageProps) {
  const [win, setWin] = useState<WindowKey>("30d");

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

  const models = scorecard ? Object.values(scorecard.models) : [];
  const hasSettled = Boolean(scorecard && scorecard.settled_dates_count > 0);
  const confAll = scorecard?.confluence ?? null;
  const confWin = confAll ? (confAll.windows?.[win] ?? confAll.windows?.all ?? confAll) : null;

  return (
    <article className="dossier-page scorecard-page" aria-labelledby="scorecard-title">
      <div className="dossier-nav">
        <button type="button" className="dossier-back-btn" onClick={onBack}>
          ← Ledger
        </button>
        <span className="sheet-folio">LIVE ACCOUNTABILITY · PHASE 1</span>
      </div>

      <header className="scorecard-head">
        <div>
          <h2 id="scorecard-title" className="scorecard-title">
            Model Scorecard
          </h2>
          <p className="scorecard-sub">
            Out-of-sample evaluation of archived forecasts against realized NSE daily
            closes at exact T+3D and T+5D trading horizons.
          </p>
        </div>

        {scorecard && (
          <div className="scorecard-win-tabs" role="tablist" aria-label="Evaluation window">
            {(["30d", "90d", "all"] as WindowKey[]).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={win === k}
                className={`marker-toggle ${win === k ? "active" : ""}`}
                onClick={() => setWin(k)}
              >
                {k.toUpperCase()}
              </button>
            ))}
          </div>
        )}
      </header>

      {!scorecard && (
        <div className="notice-box">
          <p>Scorecard ledger is initializing.</p>
          <small>
            Daily forecasts are archived under <code>history/</code>. Once T+3D and
            T+5D trading sessions settle, <code>scorecard.json</code> will publish
            realized Rank IC, hit rates, and benchmark spreads here automatically.
          </small>
        </div>
      )}

      {scorecard && !hasSettled && (
        <div className="notice-box">
          <p>Awaiting first T+3D / T+5D settlement.</p>
          <small>
            Tracking {models.length} models. Pending forecast dates:{" "}
            {scorecard.pending_dates.length > 0
              ? scorecard.pending_dates.map(formatShortDate).join(", ")
              : "none"}
            . Metrics populate automatically once exit trading sessions close.
          </small>
        </div>
      )}

      {scorecard && hasSettled && (
        <>
          <div className="table-wrap">
            <table className="ohlc-table scorecard-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th>H</th>
                  <th>Dates</th>
                  <th>Rank IC (t)</th>
                  <th>Hit %</th>
                  <th>Top-10</th>
                  <th>vs Univ</th>
                  <th>Spread</th>
                  <th>MAE</th>
                </tr>
              </thead>
              <tbody>
                {models.map((m) => {
                  const stats = m.windows[win] ?? m.windows.all;
                  const icBull = (stats?.mean_rank_ic ?? 0) > 0;
                  const exBull = (stats?.excess_top_k_pct ?? 0) >= 0;
                  const spBull = (stats?.spread_pct ?? 0) >= 0;

                  return (
                    <tr key={m.id}>
                      <td className="col-strong">{m.label}</td>
                      <td>{m.horizon}D</td>
                      <td>{stats ? stats.n_dates : 0}</td>
                      <td className={stats?.mean_rank_ic !== null ? (icBull ? "text-bull" : "text-bear") : ""}>
                        {fmtIc(stats)}
                      </td>
                      <td>{fmtOptPct(stats?.hit_rate_pct)}</td>
                      <td>{fmtOptPct(stats?.top_k_ret_pct, true)}</td>
                      <td className={stats?.excess_top_k_pct !== null ? (exBull ? "text-bull" : "text-bear") : ""}>
                        {fmtOptPct(stats?.excess_top_k_pct, true)}
                      </td>
                      <td className={stats?.spread_pct !== null ? (spBull ? "text-bull" : "text-bear") : ""}>
                        {fmtOptPct(stats?.spread_pct, true)}
                      </td>
                      <td>{stats?.mae_pct !== null && stats?.mae_pct !== undefined ? `${stats.mae_pct.toFixed(2)}%` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="scorecard-footnote">
            Evaluated {scorecard.settled_dates_count} settled date(s) · Top-10 shows
            mean realized equal-weight return of top-ranked names; <em>vs Univ</em> is
            excess return over equal-weight constituents. Updated{" "}
            {formatUpdatedAt(scorecard.generated_at_utc)} IST.
          </p>

          {confAll && confWin && confWin.n_dates > 0 && (
            <section className="scorecard-confluence" aria-labelledby="confluence-scorecard-title">
              <div className="scorecard-section-head">
                <div>
                  <h3 id="confluence-scorecard-title" className="scorecard-section-title">
                    Confluence Track Record
                  </h3>
                  <p className="scorecard-sub">
                    Realized T+{confAll.horizon}D performance split by 4-pillar alignment
                    (Model Forecast, Trend, ≥1.5× Volume, and Validated Pattern).
                  </p>
                </div>
                {confWin.aligned_spread_pct !== null && (
                  <span
                    className={`scorecard-spread-pill ${confWin.aligned_spread_pct >= 0 ? "text-bull" : "text-bear"}`}
                  >
                    Aligned Spread: {fmtOptPct(confWin.aligned_spread_pct, true)}
                    {confWin.aligned_excess_spread_pct !== null
                      ? ` · Ex Univ ${fmtOptPct(confWin.aligned_excess_spread_pct, true)}`
                      : ""}
                  </span>
                )}
              </div>

              <div className="table-wrap">
                <table className="ohlc-table scorecard-table">
                  <thead>
                    <tr>
                      <th>Cohort</th>
                      <th>Avg / Day</th>
                      <th>Settled Obs</th>
                      <th>Mean T+{confAll.horizon}D</th>
                      <th>vs Univ</th>
                      <th>Hit %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {COHORT_ORDER.map(({ key, label, tone }) => {
                      const c = confWin.cohorts[key];
                      const retBull = (c.mean_ret_pct ?? 0) >= 0;
                      const exBull = (c.excess_vs_univ_pct ?? 0) >= 0;
                      return (
                        <tr key={key}>
                          <td className={`col-strong ${tone}`}>{label}</td>
                          <td>{c.avg_names_per_day.toFixed(1)}</td>
                          <td>{c.n_obs.toLocaleString()}</td>
                          <td className={c.mean_ret_pct !== null ? (retBull ? "text-bull" : "text-bear") : ""}>
                            {fmtOptPct(c.mean_ret_pct, true)}
                          </td>
                          <td className={c.excess_vs_univ_pct !== null ? (exBull ? "text-bull" : "text-bear") : ""}>
                            {fmtOptPct(c.excess_vs_univ_pct, true)}
                          </td>
                          <td>{fmtOptPct(c.hit_rate_pct)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <p className="scorecard-footnote">
                Graded across {confWin.n_dates} settled session(s) using causal candlestick
                archives (<code>date ≤ signal date</code>). Hit % measures positive return for
                Aligned Bullish, negative return for Aligned Bearish, and forecast sign accuracy
                for Unconfirmed / Conflict cohorts.
              </p>
            </section>
          )}
        </>
      )}
    </article>
  );
}
