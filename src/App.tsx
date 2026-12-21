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

export function App() {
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
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <span className="brand-glyph" aria-hidden="true">
            白泽
          </span>
          <div>
            <h1 className="brand-name">baize</h1>
            <p className="brand-sub">Nifty 50 · AI Forecast Screener</p>
          </div>
        </div>

        <div className="topbar-controls">
          {indexData && indexData.history_dates.length > 0 && (
            <select
              className="date-select"
              aria-label="Select screening date"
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
            className="refresh-btn"
            onClick={() => void loadData(selectedDate)}
            disabled={loading}
            aria-label="Refresh screening data"
            title="Refresh"
          >
            <span className={loading ? "spin" : ""}>↻</span>
          </button>
        </div>
      </header>

      <main className="content">
        {error && !payload && (
          <div className="state-card error">
            <p>Could not load screening data.</p>
            <small>{error}</small>
            <button
              type="button"
              className="primary-btn"
              onClick={() => void loadData(selectedDate)}
            >
              Retry
            </button>
          </div>
        )}

        {loading && !payload && (
          <div className="skeleton-list" aria-busy="true">
            <div className="skeleton hero-skel" />
            <div className="skeleton card-skel" />
            <div className="skeleton card-skel" />
            <div className="skeleton card-skel" />
          </div>
        )}

        {payload && summary && (
          <>
            {error && (
              <div className="inline-warn">
                Showing cached snapshot ({error}).
              </div>
            )}

            <section className="hero-card" aria-label="Market summary">
              <div className="hero-top">
                <div>
                  <span className="hero-kicker">
                    Market Close · {formatShortDate(payload.last_market_date)}
                  </span>
                  <div className="hero-stat-row">
                    <span className="hero-avg">
                      {formatPct(summary.avg_pred_return_pct)}
                    </span>
                    <span className="hero-avg-label">
                      avg {payload.pred_len}-day forecast
                    </span>
                  </div>
                </div>
                <span className="model-tag">{shortModelName(payload.model)}</span>
              </div>

              <div className="breadth-bar" aria-label="Bullish versus bearish count">
                <div
                  className="breadth-bull"
                  style={{ width: `${bullRatio}%` }}
                />
              </div>
              <div className="breadth-labels">
                <span className="text-bull">
                  ● {summary.bullish_count} Bullish
                </span>
                <span className="muted-text">{summary.total_stocks} Stocks</span>
                <span className="text-bear">
                  {summary.bearish_count} Bearish ●
                </span>
              </div>

              <div className="movers-strip">
                <div className="movers-group">
                  <span className="movers-label">Top Gainers</span>
                  <div className="chip-row">
                    {summary.top_gainers.slice(0, 3).map((sym) => {
                      const s = stockBySymbol.get(sym);
                      return (
                        <button
                          key={sym}
                          type="button"
                          className="mover-chip bull"
                          onClick={() => s && setActiveStock(s)}
                        >
                          {sym} {s ? formatPct(s.pred_return_pct) : ""}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="movers-group">
                  <span className="movers-label">Top Losers</span>
                  <div className="chip-row">
                    {summary.top_losers.slice(0, 3).map((sym) => {
                      const s = stockBySymbol.get(sym);
                      return (
                        <button
                          key={sym}
                          type="button"
                          className="mover-chip bear"
                          onClick={() => s && setActiveStock(s)}
                        >
                          {sym} {s ? formatPct(s.pred_return_pct) : ""}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>

            <section className="controls-bar" aria-label="Filter and sort stocks">
              <div className="search-wrap">
                <span className="search-icon" aria-hidden="true">
                  ⌕
                </span>
                <input
                  type="search"
                  className="search-input"
                  placeholder="Search symbol or company..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="clear-btn"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                  >
                    ✕
                  </button>
                )}
              </div>

              <div className="filter-row">
                <div className="pill-tabs" role="tablist" aria-label="Sentiment filter">
                  {(
                    [
                      ["all", "All"],
                      ["bullish", "Bullish"],
                      ["bearish", "Bearish"],
                      ["watchlist", `★ ${watchlist.length}`],
                    ] as Array<[FilterMode, string]>
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      role="tab"
                      aria-selected={filter === mode}
                      className={`tab-pill ${filter === mode ? "active" : ""}`}
                      onClick={() => setFilter(mode)}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <select
                  className="sort-select"
                  aria-label="Sort stocks"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                >
                  <option value="return_desc">Return ↓</option>
                  <option value="return_asc">Return ↑</option>
                  <option value="range_desc">Swing ↓</option>
                  <option value="symbol_asc">A – Z</option>
                </select>
              </div>
            </section>

            {filteredStocks.length === 0 ? (
              <div className="state-card">
                <p>
                  {filter === "watchlist" && watchlist.length === 0
                    ? "Your watchlist is empty. Tap ☆ on any stock to pin it here."
                    : "No stocks match your current filters."}
                </p>
              </div>
            ) : (
              <section className="stock-list" aria-label="Ranked stocks">
                {filteredStocks.map((stock) => {
                  const isBull = stock.pred_return_pct >= 0;
                  const watched = watchSet.has(stock.symbol);
                  return (
                    <article
                      key={stock.symbol}
                      className="stock-card"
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
                      <div className="card-left">
                        <button
                          type="button"
                          className={`star-btn ${watched ? "active" : ""}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleWatch(stock.symbol);
                          }}
                          aria-label={
                            watched
                              ? `Unstar ${stock.symbol}`
                              : `Star ${stock.symbol}`
                          }
                        >
                          {watched ? "★" : "☆"}
                        </button>
                        <div className="stock-id">
                          <div className="stock-symbol">{stock.symbol}</div>
                          <div className="stock-name">{stock.name}</div>
                          <div className="stock-prices">
                            {formatINR(stock.last_close)}{" "}
                            <span className="arrow">→</span>{" "}
                            <span className={isBull ? "text-bull" : "text-bear"}>
                              {formatINR(stock.pred_end_close)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="card-right">
                        <Sparkline stock={stock} />
                        <span className={`pct-pill ${isBull ? "bull" : "bear"}`}>
                          {formatPct(stock.pred_return_pct)}
                        </span>
                      </div>
                    </article>
                  );
                })}
              </section>
            )}

            <footer className="footer">
              <p className="disclaimer">
                Research signals only — generated by an AI time-series model
                (Kronos) and not financial advice.
              </p>
              <p className="meta-line">
                Updated {formatUpdatedAt(payload.generated_at_utc)} IST
                {payload.elapsed_seconds ? ` · ${payload.elapsed_seconds}s compute` : ""}
                {payload.devices?.length ? ` · ${payload.devices.length}× T4` : ""}
              </p>
            </footer>
          </>
        )}
      </main>

      <StockSheet
        stock={activeStock}
        isWatched={activeStock ? watchSet.has(activeStock.symbol) : false}
        onToggleWatch={toggleWatch}
        onClose={() => setActiveStock(null)}
      />
    </div>
  );
}

export default App;
