import { useEffect, useState } from "react";
import { formatPct, formatShortDate, formatUpdatedAt } from "../api";
import type { ScorecardBundle, ScorecardWindow } from "../types";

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
        </>
      )}
    </article>
  );
}
