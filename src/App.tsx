import { useCallback, useEffect, useMemo, useState } from "react";
import {
  computeProjectedRangePct,
  fetchHistory,
  fetchIndex,
  fetchLatest,
  formatINR,
  formatPct,
  formatShortDate,
  formatUpdatedAt,
  loadWatchlist,
  saveWatchlist,
  shortModelName,
} from "./api";
import { Sparkline } from "./components/Sparkline";
import { StockSheet } from "./components/StockSheet";
import type {
  FilterMode,
  ScreenIndex,
  ScreenPayload,
  SortMode,
  StockPrediction,
} from "./types";

const THEME_KEY = "baize:theme:v1";

function loadInitialTheme(): "paper" | "ink" {
  try {
    return localStorage.getItem(THEME_KEY) === "ink" ? "ink" : "paper";
  } catch {
    return "paper";
  }
}

export function App() {
  const [theme, setTheme] = useState<"paper" | "ink">(loadInitialTheme);
  const [indexData, setIndexData] = useState<ScreenIndex | null>(null);
  const [payload, setPayload] = useState<ScreenPayload | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>("latest");
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState<string>("");
  const [filter, setFilter] = useState<FilterMode>("all");
  const [sortMode, setSortMode] = useState<SortMode>("return_desc");
  const [watchlist, setWatchlist] = useState<string[]>(() => loadWatchlist());
  const [activeStock, setActiveStock] = useState<StockPrediction | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore storage errors
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", theme === "paper" ? "#f3eee3" : "#11100e");
    }
  }, [theme]);

  const loadData = useCallback(async (targetDate: string) => {
    setLoading(true);
    setError(null);
    try {
      const [idx, data] = await Promise.all([
        fetchIndex(),
        targetDate === "latest" ? fetchLatest() : fetchHistory(targetDate),
      ]);
      setIndexData(idx);
      setPayload(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(selectedDate);
  }, [loadData, selectedDate]);

  const toggleWatch = useCallback((symbol: string) => {
    setWatchlist((prev) => {
      const next = prev.includes(symbol)
        ? prev.filter((s) => s !== symbol)
        : [...prev, symbol];
      saveWatchlist(next);
      return next;
    });
  }, []);

  const watchSet = useMemo(() => new Set(watchlist), [watchlist]);

  const stockBySymbol = useMemo(() => {
    const map = new Map<string, StockPrediction>();
    for (const s of payload?.results ?? []) {
      map.set(s.symbol, s);
    }
    return map;
  }, [payload]);

  const rankBySymbol = useMemo(() => {
    const map = new Map<string, number>();
    (payload?.results ?? []).forEach((s, i) => map.set(s.symbol, i + 1));
    return map;
  }, [payload]);

  const filteredStocks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (payload?.results ?? []).filter((s) => {
      if (filter === "bullish" && s.pred_return_pct <= 0) return false;
      if (filter === "bearish" && s.pred_return_pct >= 0) return false;
      if (filter === "watchlist" && !watchSet.has(s.symbol)) return false;
      if (q) {
        return (
          s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...list].sort((a, b) => {
      switch (sortMode) {
        case "return_desc":
          return b.pred_return_pct - a.pred_return_pct;
        case "return_asc":
          return a.pred_return_pct - b.pred_return_pct;
        case "symbol_asc":
          return a.symbol.localeCompare(b.symbol);
        case "range_desc":
          return computeProjectedRangePct(b) - computeProjectedRangePct(a);
      }
    });
  }, [payload, query, filter, sortMode, watchSet]);

  const summary = payload?.summary;
  const bullRatio =
    summary && summary.total_stocks > 0
      ? (summary.bullish_count / summary.total_stocks) * 100
      : 50;

  return (
    <div className="broadsheet">
      <header className="masthead">
        <div className="masthead-utility">
          <span className="edition-line">
            NIFTY 50 ·{" "}
            {payload
              ? formatShortDate(payload.last_market_date).toUpperCase()
              : "EDITION"}
            {payload ? ` · ${shortModelName(payload.model).toUpperCase()}` : ""}
          </span>

          <div className="utility-actions">
            {indexData && indexData.history_dates.length > 0 && (
              <select
                className="inline-select"
                aria-label="Select archive date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
              >
                <option value="latest">
                  Latest ({formatShortDate(indexData.latest_market_date)})
                </option>
                {indexData.history_dates.map((d) => (
                  <option key={d} value={d}>
                    {formatShortDate(d)}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              className="utility-btn"
              onClick={() => setTheme((t) => (t === "paper" ? "ink" : "paper"))}
              title={theme === "paper" ? "Switch to Ink mode" : "Switch to Paper mode"}
            >
              {theme === "paper" ? "INK" : "PAPER"}
            </button>
            <button
              type="button"
              className="utility-btn"
              onClick={() => void loadData(selectedDate)}
              disabled={loading}
              aria-label="Refresh edition"
              title="Refresh"
            >
              <span className={loading ? "spin" : ""}>↻</span>
            </button>
          </div>
        </div>

        <div className="masthead-title-row">
          <div className="seal" aria-hidden="true">
            <span>白</span>
            <span>泽</span>
          </div>
          <div className="masthead-center">
            <h1 className="wordmark">baize</h1>
            <p className="tagline">
              Five-day market almanac · <em>seeing beneath the noise</em>
            </p>
          </div>
          <div className="masthead-spacer" aria-hidden="true">
            <span className="vertical-note">山海经</span>
          </div>
        </div>
      </header>

      <main className="main-flow">
        {error && !payload && (
          <div className="notice-box notice-error">
            <p>Unable to retrieve the latest edition.</p>
            <small>{error}</small>
            <button
              type="button"
              className="ink-btn"
              onClick={() => void loadData(selectedDate)}
            >
              Reload
            </button>
          </div>
        )}

        {loading && !payload && (
          <div className="loading-sheet" aria-busy="true">
            <p>Typesetting latest edition…</p>
          </div>
        )}

        {payload && summary && (
          <>
            {error && (
              <div className="notice-inline">
                Showing cached copy ({error}).
              </div>
            )}

            <section className="lead-section" aria-label="Market overview">
              <div className="lead-grid">
                <div className="lead-headline">
                  <span className="kicker">Index Forecast Pulse</span>
                  <div
                    className={`lead-figure ${
                      summary.avg_pred_return_pct >= 0 ? "text-bull" : "text-bear"
                    }`}
                  >
                    {formatPct(summary.avg_pred_return_pct)}
                  </div>
                  <p className="lead-caption">
                    Mean {payload.pred_len}-day projected return across{" "}
                    {summary.total_stocks} constituents.
                  </p>
                </div>

                <div className="lead-movers">
                  <div className="mover-col">
                    <span className="kicker">Strongest</span>
                    {summary.top_gainers.slice(0, 3).map((sym) => {
                      const s = stockBySymbol.get(sym);
                      return (
                        <button
                          key={sym}
                          type="button"
                          className="mover-row"
                          onClick={() => s && setActiveStock(s)}
                        >
                          <span className="mover-sym">{sym}</span>
                          <span className="mover-val text-bull">
                            {s ? formatPct(s.pred_return_pct) : ""}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="mover-col">
                    <span className="kicker">Weakest</span>
                    {summary.top_losers.slice(0, 3).map((sym) => {
                      const s = stockBySymbol.get(sym);
                      return (
                        <button
                          key={sym}
                          type="button"
                          className="mover-row"
                          onClick={() => s && setActiveStock(s)}
                        >
                          <span className="mover-sym">{sym}</span>
                          <span className="mover-val text-bear">
                            {s ? formatPct(s.pred_return_pct) : ""}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="breadth-block">
                <div className="breadth-caption">
                  <span className="text-bull">
                    {summary.bullish_count} Advancing
                  </span>
                  <span className="breadth-mid">Market Breadth</span>
                  <span className="text-bear">
                    {summary.bearish_count} Declining
                  </span>
                </div>
                <div className="breadth-track" aria-hidden="true">
                  <div
                    className="breadth-fill-bull"
                    style={{ width: `${bullRatio}%` }}
                  />
                </div>
              </div>
            </section>

            <section className="toolbar" aria-label="Search and filter">
              <div className="search-line">
                <span className="search-label">INDEX</span>
                <input
                  type="search"
                  className="search-field"
                  placeholder="Find symbol or company…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="clear-link"
                    onClick={() => setQuery("")}
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="tab-strip">
                <div className="tabs" role="tablist" aria-label="Outlook filter">
                  {(
                    [
                      ["all", `All (${summary.total_stocks})`],
                      ["bullish", `Advancing (${summary.bullish_count})`],
                      ["bearish", `Declining (${summary.bearish_count})`],
                      ["watchlist", `Pinned (${watchlist.length})`],
                    ] as Array<[FilterMode, string]>
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      role="tab"
                      aria-selected={filter === mode}
                      className={`tab-link ${filter === mode ? "active" : ""}`}
                      onClick={() => setFilter(mode)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <select
                  className="inline-select sort-inline"
                  aria-label="Sort ledger"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                >
                  <option value="return_desc">Sort: Return ↓</option>
                  <option value="return_asc">Sort: Return ↑</option>
                  <option value="range_desc">Sort: Swing ↓</option>
                  <option value="symbol_asc">Sort: A – Z</option>
                </select>
              </div>
            </section>

            {filteredStocks.length === 0 ? (
              <div className="notice-box">
                <p>
                  {filter === "watchlist" && watchlist.length === 0
                    ? "No pinned issues yet. Mark any row with ☆ to keep it at hand."
                    : "No issues match the current filter."}
                </p>
              </div>
            ) : (
              <section className="ledger" aria-label="Constituent forecast ledger">
                <div className="ledger-head" aria-hidden="true">
                  <span>#</span>
                  <span>Issue</span>
                  <span className="col-spark">Path</span>
                  <span className="col-ret">5D Est.</span>
                </div>

                {filteredStocks.map((stock) => {
                  const isBull = stock.pred_return_pct >= 0;
                  const watched = watchSet.has(stock.symbol);
                  const rank = rankBySymbol.get(stock.symbol) ?? 0;
                  return (
                    <article
                      key={stock.symbol}
                      className="ledger-row"
                      onClick={() => setActiveStock(stock)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setActiveStock(stock);
                        }
                      }}
                      tabIndex={0}
                      role="button"
                      aria-label={`${stock.symbol}: ${formatPct(stock.pred_return_pct)} predicted return`}
                    >
                      <div className="row-rank">
                        <span>{String(rank).padStart(2, "0")}</span>
                        <button
                          type="button"
                          className={`pin-btn ${watched ? "active" : ""}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleWatch(stock.symbol);
                          }}
                          aria-label={
                            watched
                              ? `Unpin ${stock.symbol}`
                              : `Pin ${stock.symbol}`
                          }
                        >
                          {watched ? "★" : "☆"}
                        </button>
                      </div>

                      <div className="row-issue">
                        <div className="issue-top">
                          <span className="issue-symbol">{stock.symbol}</span>
                        </div>
                        <div className="issue-name">{stock.name}</div>
                        <div className="issue-price">
                          {formatINR(stock.last_close)} →{" "}
                          <span className={isBull ? "text-bull" : "text-bear"}>
                            {formatINR(stock.pred_end_close)}
                          </span>
                        </div>
                      </div>

                      <div className="row-spark">
                        <Sparkline stock={stock} />
                      </div>

                      <div className="row-ret">
                        <span className={`ret-stamp ${isBull ? "bull" : "bear"}`}>
                          {formatPct(stock.pred_return_pct)}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </section>
            )}

            <footer className="colophon">
              <div className="colophon-seal" aria-hidden="true">
                白泽
              </div>
              <p className="colophon-text">
                Generated from time-series forecasts by <em>Kronos</em> for
                independent research — not investment advice.
              </p>
              <p className="colophon-meta">
                Printed {formatUpdatedAt(payload.generated_at_utc)} IST
                {payload.elapsed_seconds ? ` · ${payload.elapsed_seconds}s` : ""}
                {payload.devices?.length ? ` · ${payload.devices.length}× T4` : ""}
              </p>
            </footer>
          </>
        )}
      </main>

      <StockSheet
        stock={activeStock}
        rank={activeStock ? (rankBySymbol.get(activeStock.symbol) ?? null) : null}
        isWatched={activeStock ? watchSet.has(activeStock.symbol) : false}
        onToggleWatch={toggleWatch}
        onClose={() => setActiveStock(null)}
      />
    </div>
  );
}

export default App;
