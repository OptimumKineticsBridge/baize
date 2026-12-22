import { useMemo, useState } from "react";
import { formatINR, formatPct, formatShortDate } from "../api";
import type { StockHistoryRow } from "../types";

interface StockTrackRecordCardProps {
  symbol: string;
  activeModelId: string;
  activeModelLabel: string;
  rows: StockHistoryRow[];
}

export function StockTrackRecordCard({
  symbol,
  activeModelId,
  activeModelLabel,
  rows,
}: StockTrackRecordCardProps) {
  const [viewMode, setViewMode] = useState<"active" | "all">("active");

  const horizon = activeModelId === "lgbm-3d" ? 3 : 5;

  const modelStats = useMemo(() => {
    let settled = 0;
    let hits = 0;
    let absErrSum = 0;

    for (const r of rows) {
      const pred = r.p[activeModelId];
      const act = horizon === 3 ? r.a3 : r.a5;
      if (typeof pred !== "number" || typeof act !== "number") continue;
      settled += 1;
      if ((pred > 0 && act > 0) || (pred < 0 && act < 0) || (pred === 0 && act === 0)) {
        hits += 1;
      }
      absErrSum += Math.abs(pred - act);
    }

    return {
      settled,
      hits,
      hitRatePct: settled > 0 ? Math.round((hits / settled) * 100) : null,
      maePct: settled > 0 ? absErrSum / settled : null,
    };
  }, [rows, activeModelId, horizon]);

  const modelCols = useMemo(() => {
    const order = [
      "consensus",
      "lgbm-5d",
      "lgbm-3d",
      "kronos-base",
      "chronos-3-small",
      "chronos-3-base",
      "chronos-2",
      "chronos-bolt",
    ];
    const present = new Set<string>();
    for (const r of rows) {
      for (const k of Object.keys(r.p)) present.add(k);
    }
    return [
      ...order.filter((m) => present.has(m)),
      ...Array.from(present)
        .filter((m) => !order.includes(m))
        .sort(),
    ];
  }, [rows]);

  if (!rows || rows.length === 0) return null;

  return (
    <section
      className="dossier-block track-card"
      aria-label={`Prior forecasts and outcomes for ${symbol}`}
    >
      <div className="section-head-row">
        <span className="kicker">
          Prior Forecasts · {symbol} ({rows.length} sessions)
        </span>
        <div className="track-toggle" role="group" aria-label="Track record view">
          <button
            type="button"
            className={`risk-mult-btn ${viewMode === "active" ? "active" : ""}`}
            onClick={() => setViewMode("active")}
          >
            {activeModelLabel}
          </button>
          <button
            type="button"
            className={`risk-mult-btn ${viewMode === "all" ? "active" : ""}`}
            onClick={() => setViewMode("all")}
          >
            All Oracles
          </button>
        </div>
      </div>

      {modelStats.settled > 0 ? (
        <div className="track-summary">
          <span>
            <strong>
              {modelStats.hits}/{modelStats.settled}
            </strong>{" "}
            {horizon}D direction hits ({modelStats.hitRatePct}%)
          </span>
          <span>
            MAE <strong>{modelStats.maePct?.toFixed(2)}%</strong>
          </span>
        </div>
      ) : (
        <p className="track-pending-note">
          Recorded prior calls below are awaiting {horizon}-session settlement.
        </p>
      )}

      <div className="table-wrap">
        {viewMode === "active" ? (
          <table className="ohlc-table track-table">
            <thead>
              <tr>
                <th>Issued</th>
                <th>Entry</th>
                <th>{horizon}D Pred</th>
                <th>Actual {horizon}D</th>
                <th>Outcome</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 12).map((r) => {
                const pred = r.p[activeModelId];
                const act = horizon === 3 ? r.a3 : r.a5;
                const actClose = horizon === 3 ? r.c3 : r.c5;
                const settled = typeof pred === "number" && typeof act === "number";
                const isHit =
                  settled &&
                  ((pred > 0 && act > 0) ||
                    (pred < 0 && act < 0) ||
                    (pred === 0 && act === 0));

                return (
                  <tr key={r.d}>
                    <td>{formatShortDate(r.d)}</td>
                    <td>{formatINR(r.e)}</td>
                    <td
                      className={
                        typeof pred === "number"
                          ? pred >= 0
                            ? "text-bull"
                            : "text-bear"
                          : ""
                      }
                    >
                      {typeof pred === "number" ? formatPct(pred) : "—"}
                    </td>
                    <td
                      className={
                        typeof act === "number"
                          ? act >= 0
                            ? "text-bull"
                            : "text-bear"
                          : ""
                      }
                    >
                      {typeof act === "number"
                        ? `${formatPct(act)}${typeof actClose === "number" ? ` (${actClose.toFixed(0)})` : ""}`
                        : "Pending"}
                    </td>
                    <td>
                      {settled ? (
                        <span className={`outcome-tag ${isHit ? "hit" : "miss"}`}>
                          {isHit ? "✓ HIT" : "✗ MISS"}
                        </span>
                      ) : (
                        <span className="outcome-tag pending">OPEN</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <table className="ohlc-table track-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Actual 5D</th>
                {modelCols.map((m) => (
                  <th key={m}>{m.replace("chronos-", "chr-").replace("kronos-", "kro-")}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 12).map((r) => (
                <tr key={r.d}>
                  <td>{formatShortDate(r.d)}</td>
                  <td
                    className={
                      typeof r.a5 === "number"
                        ? r.a5 >= 0
                          ? "text-bull"
                          : "text-bear"
                        : ""
                    }
                  >
                    {typeof r.a5 === "number" ? formatPct(r.a5) : "Pending"}
                  </td>
                  {modelCols.map((m) => {
                    const p = r.p[m];
                    return (
                      <td
                        key={m}
                        className={
                          typeof p === "number"
                            ? p >= 0
                              ? "text-bull"
                              : "text-bear"
                            : ""
                        }
                      >
                        {typeof p === "number" ? formatPct(p) : "—"}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
