import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  computeProjectedRangePct,
  evaluateDataHealth,
  fetchByPath,
  fetchCandlesticks,
  fetchIndex,
  fetchLatest,
  fetchModelHistory,
  fetchScorecard,
  fetchStockHistory,
  formatINR,
  formatPct,
  formatShortDate,
  formatUpdatedAt,
  getStockTurnoverCr,
  loadWatchlist,
  saveWatchlist,
  shortModelName,
} from "./api";
import { ConsentBanner } from "./components/ConsentBanner";
import { FreshnessBanner } from "./components/FreshnessBanner";
import { HomeDesk } from "./components/HomeDesk";
import { RegimePill } from "./components/RegimePill";
import { ScorecardPage } from "./components/ScorecardPage";
import { Sparkline } from "./components/Sparkline";
import { StockSheet, type ModelComparisonRow } from "./components/StockSheet";
import type {
  FilterMode,
  ModelType,
  ScorecardBundle,
  ScreenIndex,
  ScreenPayload,
  SortMode,
  StockHistoryBundle,
  StockPrediction,
  TechFilterMode,
  TurnoverFloor,
} from "./types";
import type { CandlestickBundle } from "./v3/types";

const THEME_KEY = "baize:theme:v1";
const TURNOVER_KEY = "baize:turnover-floor:v1";

function loadTurnoverFloor(): TurnoverFloor {
  try {
    const raw = Number(localStorage.getItem(TURNOVER_KEY));
    return raw === 10 || raw === 25 ? raw : 0;
  } catch {
    return 0;
  }
}

type AppRoute =
  | { view: "ledger" }
  | { view: "scorecard" }
  | { view: "stock"; symbol: string };

function readRouteFromHash(): AppRoute {
  const h = window.location.hash;
  if (h === "#/scorecard") return { view: "scorecard" };
  const m = h.match(/^#\/stock\/([A-Za-z0-9&_-]+)$/);
  if (m) return { view: "stock", symbol: decodeURIComponent(m[1]).toUpperCase() };
  return { view: "ledger" };
}

function loadInitialTheme(): "paper" | "ink" {
  try {
    return localStorage.getItem(THEME_KEY) === "ink" ? "ink" : "paper";
  } catch {
    return "paper";
  }
}

interface OracleOption {
  id: string;
  label: string;
  type: ModelType;
  path: string;
}

export function App() {
  const [theme, setTheme] = useState<"paper" | "ink">(loadInitialTheme);
  const [indexData, setIndexData] = useState<ScreenIndex | null>(null);
  const [selectedModelId, setSelectedModelId] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<string>("latest");
  const [bundleCache, setBundleCache] = useState<Record<string, ScreenPayload>>({});
  const [candlesData, setCandlesData] = useState<CandlestickBundle | null>(null);
  const [modelLoadErrors, setModelLoadErrors] = useState<Record<string, string>>({});
  const [scorecard, setScorecard] = useState<ScorecardBundle | null>(null);
  const [stockHistory, setStockHistory] = useState<StockHistoryBundle | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState<string>("");
  const [filter, setFilter] = useState<FilterMode>("all");
  const [techFilter, setTechFilter] = useState<TechFilterMode>("all");
  const [turnoverFloor, setTurnoverFloor] = useState<TurnoverFloor>(loadTurnoverFloor);
  const [sortMode, setSortMode] = useState<SortMode>("return_desc");
  const [watchlist, setWatchlist] = useState<string[]>(() => loadWatchlist());
  const [route, setRoute] = useState<AppRoute>(() => readRouteFromHash());
  const activeSymbol = route.view === "stock" ? route.symbol : null;
  const savedScrollY = useRef<number>(0);
  const initRef = useRef(false);

  useEffect(() => {
    const onHashChange = () => {
      const next = readRouteFromHash();
      setRoute(next);
      if (next.view === "ledger") {
        requestAnimationFrame(() => {
          window.scrollTo({ top: savedScrollY.current, behavior: "auto" });
        });
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const openStock = useCallback((symbol: string) => {
    if (readRouteFromHash().view === "ledger") {
      savedScrollY.current = window.scrollY;
    }
    window.location.hash = `#/stock/${encodeURIComponent(symbol)}`;
    setRoute({ view: "stock", symbol });
  }, []);

  const openScorecard = useCallback(() => {
    if (readRouteFromHash().view === "ledger") {
      savedScrollY.current = window.scrollY;
    }
    window.location.hash = "#/scorecard";
    setRoute({ view: "scorecard" });
  }, []);

  const closeStock = useCallback(() => {
    if (window.location.hash && window.location.hash !== "#/") {
      window.history.back();
    } else {
      setRoute({ view: "ledger" });
    }
  }, []);

  const goHome = useCallback(() => {
    if (window.location.hash && window.location.hash !== "#/") {
      window.location.hash = "#/";
    }
    setRoute({ view: "ledger" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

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

  const oracles = useMemo<OracleOption[]>(() => {
    if (!indexData) return [];
    const list: OracleOption[] = [];
    if (indexData.consensus_path && indexData.models && indexData.models.length > 1) {
      list.push({
        id: "consensus",
        label: "Consensus",
        type: "consensus",
        path: indexData.consensus_path,
      });
    }
    if (indexData.models && indexData.models.length > 0) {
      for (const m of indexData.models) {
        list.push({ id: m.id, label: m.label, type: m.type, path: m.path });
      }
    } else {
      list.push({
        id: indexData.primary_model_id ?? "kronos-base",
        label: shortModelName(indexData.model),
        type: "ohlc",
        path: indexData.latest_path || "data/latest.json",
      });
    }
    return list;
  }, [indexData]);

  const cacheKey = (modelId: string, date: string) => `${modelId}::${date}`;

  const fetchAllLatest = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError(null);
    try {
      const nextLoadErrors: Record<string, string> = {};
      const [idx, cData, sc, sh] = await Promise.all([
        fetchIndex(),
        fetchCandlesticks(forceRefresh).catch((err) => {
          nextLoadErrors.candlesticks =
            err instanceof Error ? err.message : "validation failed";
          return null;
        }),
        fetchScorecard(forceRefresh),
        fetchStockHistory(forceRefresh),
      ]);
      setIndexData(idx);
      setCandlesData(cData);
      setScorecard(sc);
      setStockHistory(sh);

      const opts: OracleOption[] = [];
      if (idx.consensus_path && idx.models && idx.models.length > 1) {
        opts.push({ id: "consensus", label: "Consensus", type: "consensus", path: idx.consensus_path });
      }
      if (idx.models && idx.models.length > 0) {
        for (const m of idx.models) {
          opts.push({ id: m.id, label: m.label, type: m.type, path: m.path });
        }
      } else {
        opts.push({
          id: idx.primary_model_id ?? "kronos-base",
          label: shortModelName(idx.model),
          type: "ohlc",
          path: idx.latest_path || "data/latest.json",
        });
      }

      // Prefetch all models for instant tab switching & side-by-side comparison
      const fetchedEntries = await Promise.all(
        opts.map(async (opt) => {
          try {
            const p = await fetchByPath(opt.path);
            return { opt, payload: p };
          } catch (err) {
            nextLoadErrors[opt.id] =
              err instanceof Error ? err.message : "failed to load";
            return null;
          }
        })
      );

      const nextMap: Record<string, ScreenPayload> = {};
      for (const entry of fetchedEntries) {
        if (entry) nextMap[cacheKey(entry.opt.id, "latest")] = entry.payload;
      }
      if (Object.keys(nextMap).length === 0) {
        const fallback = await fetchLatest();
        nextMap[cacheKey(opts[0]?.id ?? "kronos-base", "latest")] = fallback;
      }
      setModelLoadErrors(nextLoadErrors);
      setSelectedModelId((prev) => {
        if (!forceRefresh && prev && nextMap[cacheKey(prev, "latest")]) return prev;
        const firstWorking = opts.find((o) => Boolean(nextMap[cacheKey(o.id, "latest")]));
        return firstWorking?.id ?? opts[0]?.id ?? "kronos-base";
      });
      setBundleCache((prev) => (forceRefresh ? nextMap : { ...prev, ...nextMap }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;
    void fetchAllLatest(false);
  }, [fetchAllLatest]);

  // Fetch historical snapshot on demand when user changes date
  useEffect(() => {
    if (!indexData || !selectedModelId || selectedDate === "latest") return;
    const key = cacheKey(selectedModelId, selectedDate);
    if (bundleCache[key]) return;
    const isLegacy = !(indexData.models && indexData.models.length > 0);
    setLoading(true);
    setError(null);
    fetchModelHistory(selectedModelId, selectedDate, isLegacy)
      .then((data) => {
        setBundleCache((prev) => ({ ...prev, [key]: data }));
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "History snapshot unavailable.");
      })
      .finally(() => setLoading(false));
  }, [indexData, selectedModelId, selectedDate, bundleCache]);

  const activeOracle = useMemo<OracleOption | undefined>(
    () => oracles.find((o) => o.id === selectedModelId) ?? oracles[0],
    [oracles, selectedModelId]
  );

  const payload = activeOracle
    ? bundleCache[cacheKey(activeOracle.id, selectedDate)] ?? null
    : null;

  const activeModelType: ModelType =
    payload?.model_type ?? activeOracle?.type ?? "ohlc";
  const activeModelLabel: string =
    activeOracle?.label ?? payload?.model_label ?? "Kronos Base";

  // Reset "agree" filter if switching away from consensus
  useEffect(() => {
    if (filter === "agree" && activeModelType !== "consensus") {
      setFilter("all");
    }
  }, [filter, activeModelType]);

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

  const activeStock = activeSymbol ? stockBySymbol.get(activeSymbol) ?? null : null;

  const comparisonRows = useMemo<ModelComparisonRow[]>(() => {
    if (!activeSymbol || oracles.length <= 1) return [];
    const rows: ModelComparisonRow[] = [];
    for (const opt of oracles) {
      const b = bundleCache[cacheKey(opt.id, selectedDate)];
      const match = b?.results.find((r) => r.symbol === activeSymbol);
      if (match) {
        rows.push({
          id: opt.id,
          label: opt.label,
          predReturnPct: match.pred_return_pct,
          isCurrent: opt.id === activeOracle?.id,
        });
      }
    }
    return rows;
  }, [activeSymbol, oracles, bundleCache, selectedDate, activeOracle]);

  const filteredStocks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (payload?.results ?? []).filter((s) => {
      const cEntry = candlesData?.stocks[s.symbol];
      const tech = cEntry?.technicals;
      if (turnoverFloor > 0) {
        const tv = getStockTurnoverCr(s, cEntry);
        if (tv === null || tv < turnoverFloor) return false;
      }
      if (filter === "bullish" && s.pred_return_pct <= 0) return false;
      if (filter === "bearish" && s.pred_return_pct >= 0) return false;
      if (filter === "agree" && s.agreement_dir === "split") return false;
      if (filter === "watchlist" && !watchSet.has(s.symbol)) return false;
      if (techFilter === "oversold" && (tech?.rsi14 === null || tech?.rsi14 === undefined || tech.rsi14 >= 35)) {
        return false;
      }
      if (techFilter === "overbought" && (tech?.rsi14 === null || tech?.rsi14 === undefined || tech.rsi14 <= 70)) {
        return false;
      }
      if (techFilter === "trending" && (tech?.adx14 === null || tech?.adx14 === undefined || tech.adx14 < 25)) {
        return false;
      }
      if (techFilter === "vol_surge" && (!tech || tech.vol_ratio20 < 1.5)) {
        return false;
      }
      if (techFilter === "patterns" && (!cEntry || cEntry.patterns.length === 0)) {
        return false;
      }
      if (q) {
        return (
          s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...list].sort((a, b) => {
      const ta = candlesData?.stocks[a.symbol]?.technicals;
      const tb = candlesData?.stocks[b.symbol]?.technicals;
      switch (sortMode) {
        case "return_desc":
          return b.pred_return_pct - a.pred_return_pct;
        case "return_asc":
          return a.pred_return_pct - b.pred_return_pct;
        case "symbol_asc":
          return a.symbol.localeCompare(b.symbol);
        case "range_desc":
          return computeProjectedRangePct(b) - computeProjectedRangePct(a);
        case "vol_desc":
          return (tb?.vol_ratio20 ?? -1) - (ta?.vol_ratio20 ?? -1);
        case "adx_desc":
          return (tb?.adx14 ?? -1) - (ta?.adx14 ?? -1);
        case "rsi_asc":
          return (ta?.rsi14 ?? 999) - (tb?.rsi14 ?? 999);
        case "turnover_desc":
          return (
            (getStockTurnoverCr(b, candlesData?.stocks[b.symbol]) ?? -1) -
            (getStockTurnoverCr(a, candlesData?.stocks[a.symbol]) ?? -1)
          );
      }
    });
  }, [payload, candlesData, turnoverFloor, query, filter, techFilter, sortMode, watchSet]);

  const hitStatsBySymbol = useMemo(() => {
    const out = new Map<string, { hits: number; settled: number }>();
    if (!stockHistory?.stocks) return out;
    const modelId = activeOracle?.id ?? "consensus";
    const horizon = modelId === "lgbm-3d" ? 3 : 5;
    for (const [sym, entry] of Object.entries(stockHistory.stocks)) {
      let hits = 0;
      let settled = 0;
      for (const r of entry.rows) {
        const pred = r.p[modelId];
        const act = horizon === 3 ? r.a3 : r.a5;
        if (typeof pred !== "number" || typeof act !== "number") continue;
        settled += 1;
        if ((pred > 0 && act > 0) || (pred < 0 && act < 0) || (pred === 0 && act === 0)) {
          hits += 1;
        }
      }
      if (settled > 0) out.set(sym, { hits, settled });
    }
    return out;
  }, [stockHistory, activeOracle]);

  const summary = payload?.summary;
  const activeFilteredIdx = activeStock
    ? filteredStocks.findIndex((s) => s.symbol === activeStock.symbol)
    : -1;
  const prevSymbol =
    activeFilteredIdx > 0 ? filteredStocks[activeFilteredIdx - 1].symbol : null;
  const nextSymbol =
    activeFilteredIdx >= 0 && activeFilteredIdx < filteredStocks.length - 1
      ? filteredStocks[activeFilteredIdx + 1].symbol
      : null;

  const bullRatio =
    summary && summary.total_stocks > 0
      ? (summary.bullish_count / summary.total_stocks) * 100
      : 50;

  return (
    <div className="broadsheet">
      <header className="masthead">
        <div className="masthead-utility">
          <span className="edition-line">
            {(payload?.universe ?? indexData?.universe ?? "nifty500").toUpperCase()} ·{" "}
            {payload
              ? formatShortDate(payload.last_market_date).toUpperCase()
              : "EDITION"}
            {activeOracle ? ` · ${activeOracle.label.toUpperCase()}` : ""}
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
              onClick={openScorecard}
              title="Live historical model accuracy"
            >
              SCORECARD
            </button>
            <a className="utility-btn utility-link" href="/baize/v3/">
              V3 →
            </a>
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
              onClick={() => {
                setSelectedDate("latest");
                void fetchAllLatest(true);
              }}
              disabled={loading}
              aria-label="Refresh edition"
              title="Refresh"
            >
              <span className={loading ? "spin" : ""}>↻</span>
            </button>
          </div>
        </div>

        <div className="masthead-title-row">
          <a
            className="seal brand-home-link"
            href="#/"
            onClick={(e) => {
              e.preventDefault();
              goHome();
            }}
            aria-label="baize home"
          >
            <span>白</span>
            <span>泽</span>
          </a>
          <div className="masthead-center">
            <h1 className="wordmark">
              <a
                className="wordmark-link"
                href="#/"
                onClick={(e) => {
                  e.preventDefault();
                  goHome();
                }}
              >
                baize
              </a>
            </h1>
            <p className="tagline">
              Five-day market almanac · <em>seeing beneath the noise</em>
            </p>
          </div>
          <div className="masthead-spacer" aria-hidden="true">
            <span className="vertical-note">山海经</span>
          </div>
        </div>

        {oracles.length > 1 && (
          <nav className="oracle-nav" aria-label="Forecast model selector">
            <span className="oracle-nav-label">ORACLE</span>
            <div className="oracle-tabs" role="tablist">
              {oracles.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={activeOracle?.id === opt.id}
                  className={`oracle-tab ${activeOracle?.id === opt.id ? "active" : ""}`}
                  onClick={() => setSelectedModelId(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main className="main-flow">
        <FreshnessBanner
          warnings={evaluateDataHealth(
            indexData,
            payload,
            candlesData,
            modelLoadErrors
          )}
        />

        {error && !payload && (
          <div className="notice-box notice-error">
            <p>Unable to retrieve the latest edition.</p>
            <small>{error}</small>
            <button
              type="button"
              className="ink-btn"
              onClick={() => void fetchAllLatest(true)}
            >
              Reload
            </button>
          </div>
        )}

        {loading && !payload && (
          <div className="loading-sheet" aria-busy="true">
            <p>Typesetting {activeModelLabel}…</p>
          </div>
        )}

        {route.view === "scorecard" && (
          <ScorecardPage scorecard={scorecard} onBack={closeStock} />
        )}

        {route.view !== "scorecard" && payload && summary && activeStock && (
          <StockSheet
            stock={activeStock}
            candleInfo={candlesData?.stocks[activeStock.symbol] ?? null}
            activeModelId={activeOracle?.id ?? "lgbm-5d"}
            stockHistoryRows={stockHistory?.stocks[activeStock.symbol]?.rows ?? []}
            rank={rankBySymbol.get(activeStock.symbol) ?? null}
            totalStocks={payload.results.length}
            calibration={payload.calibration ?? indexData?.consensus_calibration ?? null}
            modelType={activeModelType}
            modelLabel={activeModelLabel}
            comparisonRows={comparisonRows}
            isWatched={watchSet.has(activeStock.symbol)}
            prevSymbol={prevSymbol}
            nextSymbol={nextSymbol}
            onNavigateSymbol={(sym) => {
              window.location.hash = `#/stock/${encodeURIComponent(sym)}`;
              setRoute({ view: "stock", symbol: sym });
            }}
            onToggleWatch={toggleWatch}
            onSelectModel={(id) => setSelectedModelId(id)}
            onClose={closeStock}
          />
        )}

        {route.view === "ledger" && payload && summary && (
          <>
            {error && (
              <div className="notice-inline">
                Showing cached copy ({error}).
              </div>
            )}

            <section className="lead-section" aria-label="Market overview">
              <RegimePill regime={indexData?.regime} />
              <div className="lead-grid">
                <div className="lead-headline">
                  <span className="kicker">
                    {activeModelType === "consensus"
                      ? `Consensus Pulse · ${payload.model_ids?.length ?? 0} Models`
                      : `${activeModelLabel} Pulse`}
                  </span>
                  <div
                    className={`lead-figure ${
                      summary.avg_pred_return_pct >= 0 ? "text-bull" : "text-bear"
                    }`}
                  >
                    {formatPct(summary.avg_pred_return_pct)}
                  </div>
                  <p className="lead-caption">
                    {activeModelType === "consensus" &&
                    typeof summary.unanimous_count === "number"
                      ? `${summary.unanimous_count} of ${summary.total_stocks} issues show unanimous direction across all models.`
                      : `Mean ${payload.pred_len}-day projected return across ${summary.total_stocks} constituents.`}
                  </p>
                </div>

                <div className="lead-movers">
                  <div className="mover-col">
                    <span className="kicker">Strongest</span>
                    {summary.top_gainers.slice(0, 5).map((sym) => {
                      const s = stockBySymbol.get(sym);
                      return (
                        <button
                          key={sym}
                          type="button"
                          className="mover-row"
                          onClick={() => s && openStock(sym)}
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
                    {summary.top_losers.slice(0, 5).map((sym) => {
                      const s = stockBySymbol.get(sym);
                      return (
                        <button
                          key={sym}
                          type="button"
                          className="mover-row"
                          onClick={() => s && openStock(sym)}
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

            <div className="home-layout">
              <div className="home-main">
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
                      ...(activeModelType === "consensus"
                        ? [
                            [
                              "agree",
                              `Unanimous (${summary.unanimous_count ?? 0})`,
                            ] as [FilterMode, string],
                          ]
                        : []),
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

                {candlesData && (
                  <select
                    className="inline-select turnover-inline"
                    aria-label="Minimum 20-day turnover filter"
                    value={turnoverFloor}
                    onChange={(e) => {
                      const v = Number(e.target.value) as TurnoverFloor;
                      setTurnoverFloor(v);
                      try {
                        localStorage.setItem(TURNOVER_KEY, String(v));
                      } catch {
                        // ignore
                      }
                    }}
                  >
                    <option value={0}>Liquidity: All</option>
                    <option value={10}>Turnover ≥ ₹10 Cr</option>
                    <option value={25}>Turnover ≥ ₹25 Cr</option>
                  </select>
                )}

                <select
                  className="inline-select sort-inline"
                  aria-label="Sort ledger"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                >
                  <option value="return_desc">Sort: Return ↓</option>
                  <option value="return_asc">Sort: Return ↑</option>
                  <option value="range_desc">Sort: Swing ↓</option>
                  <option value="vol_desc">Sort: Vol Surge ↓</option>
                  <option value="adx_desc">Sort: ADX ↓</option>
                  <option value="rsi_asc">Sort: RSI ↑</option>
                  <option value="turnover_desc">Sort: Liquidity ↓</option>
                  <option value="symbol_asc">Sort: A – Z</option>
                </select>
              </div>

              {candlesData && (
                <div className="tech-pills desktop-only" role="group" aria-label="PC technical screener">
                  <span className="tech-pills-label">SCREENER</span>
                  {(
                    [
                      ["all", "All"],
                      ["oversold", "RSI < 35"],
                      ["overbought", "RSI > 70"],
                      ["trending", "ADX ≥ 25"],
                      ["vol_surge", "Vol ≥ 1.5×"],
                      ["patterns", "Candle Pattern"],
                    ] as Array<[TechFilterMode, string]>
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      className={`tech-pill ${techFilter === mode ? "active" : ""}`}
                      onClick={() => setTechFilter(mode)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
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
                  <span className="pc-col col-num">1D / 20D</span>
                  <span className="pc-col col-num">RSI / ADX</span>
                  <span className="pc-col col-num">Vol× / ATR</span>
                  <span className="pc-col col-num">Liqd / EMA50</span>
                  <span className="pc-col col-num">Prior Hit</span>
                  <span className="col-spark">Path</span>
                  <span className="col-ret">5D Est.</span>
                </div>

                {filteredStocks.map((stock) => {
                  const isBull = stock.pred_return_pct >= 0;
                  const watched = watchSet.has(stock.symbol);
                  const rank = rankBySymbol.get(stock.symbol) ?? 0;
                  const cEntry = candlesData?.stocks[stock.symbol];
                  const tech = cEntry?.technicals;
                  const tvCr = getStockTurnoverCr(stock, cEntry);
                  const hitStat = hitStatsBySymbol.get(stock.symbol);
                  const modelCalls =
                    activeModelType === "consensus" && stock.model_calls
                      ? Object.entries(stock.model_calls)
                      : [];
                  const hasAgree =
                    activeModelType === "consensus" &&
                    stock.model_count &&
                    stock.agreement_count;
                  const unanimous =
                    stock.agreement_dir === "bullish" ||
                    stock.agreement_dir === "bearish";

                  return (
                    <article
                      key={stock.symbol}
                      className="ledger-row"
                      onClick={() => openStock(stock.symbol)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          openStock(stock.symbol);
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
                          {hasAgree && (
                            <span
                              className={`agree-tag ${unanimous ? "unanimous" : "split"}`}
                            >
                              {unanimous
                                ? `${stock.agreement_count}/${stock.model_count} AGREE`
                                : "SPLIT"}
                            </span>
                          )}
                          {cEntry?.patterns[0] ? (
                            <span className="candle-badge">
                              {cEntry.patterns[0].kanji}{" "}
                              {cEntry.patterns[0].name}
                            </span>
                          ) : null}
                        </div>
                        <div className="issue-name">{stock.name}</div>
                        <div className="issue-price">
                          {formatINR(stock.last_close)} →{" "}
                          <span className={isBull ? "text-bull" : "text-bear"}>
                            {formatINR(stock.pred_end_close)}
                          </span>
                        </div>
                        {modelCalls.length > 0 && (
                          <div className="model-votes-line desktop-only">
                            {modelCalls.map(([mId, val]) => (
                              <span
                                key={mId}
                                className={val >= 0 ? "text-bull" : "text-bear"}
                              >
                                {mId.replace("kronos-", "K-").replace("chronos-", "C-").replace("lgbm-", "L-")}{" "}
                                {formatPct(val)}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="pc-col pc-metric">
                        <span
                          className={
                            typeof tech?.ret_1d_pct === "number"
                              ? tech.ret_1d_pct >= 0
                                ? "text-bull"
                                : "text-bear"
                              : "muted-val"
                          }
                        >
                          {typeof tech?.ret_1d_pct === "number"
                            ? formatPct(tech.ret_1d_pct)
                            : "—"}
                        </span>
                        <span className="pc-sub">
                          {typeof tech?.ret_20d_pct === "number"
                            ? formatPct(tech.ret_20d_pct)
                            : "—"}
                        </span>
                      </div>

                      <div className="pc-col pc-metric">
                        <span
                          className={
                            tech?.rsi14 != null
                              ? tech.rsi14 < 35
                                ? "text-bull"
                                : tech.rsi14 > 70
                                  ? "text-bear"
                                  : ""
                              : "muted-val"
                          }
                        >
                          {tech?.rsi14 != null ? tech.rsi14.toFixed(0) : "—"}
                        </span>
                        <span className="pc-sub">
                          {tech?.adx14 != null ? `${tech.adx14.toFixed(0)} ADX` : "—"}
                        </span>
                      </div>

                      <div className="pc-col pc-metric">
                        <span
                          className={
                            tech && tech.vol_ratio20 >= 1.5 ? "text-bull" : ""
                          }
                        >
                          {tech ? `${tech.vol_ratio20.toFixed(1)}×` : "—"}
                        </span>
                        <span className="pc-sub">
                          {tech?.atr14_pct != null ? `${tech.atr14_pct.toFixed(1)}%` : "—"}
                        </span>
                      </div>

                      <div className="pc-col pc-metric">
                        <span>{tvCr != null ? `₹${tvCr.toFixed(0)}Cr` : "—"}</span>
                        <span
                          className={`pc-sub ${
                            tech
                              ? tech.ema50_gap_pct >= 0
                                ? "text-bull"
                                : "text-bear"
                              : ""
                          }`}
                        >
                          {tech ? `${formatPct(tech.ema50_gap_pct)}` : "—"}
                        </span>
                      </div>

                      <div className="pc-col pc-metric">
                        {hitStat ? (
                          <>
                            <span>
                              {Math.round((hitStat.hits / hitStat.settled) * 100)}%
                            </span>
                            <span className="pc-sub">
                              {hitStat.hits}/{hitStat.settled}
                            </span>
                          </>
                        ) : (
                          <span className="muted-val">—</span>
                        )}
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
              </div>

              <HomeDesk
                indexData={indexData}
                payload={payload}
                candlesData={candlesData}
                scorecard={scorecard}
                activeModelId={activeOracle?.id ?? "consensus"}
                onSelectModel={(id) => setSelectedModelId(id)}
                onOpenStock={openStock}
                onOpenScorecard={openScorecard}
              />
            </div>

            <footer className="colophon">
              <div className="colophon-seal" aria-hidden="true">
                白泽
              </div>
              <p className="colophon-text">
                Generated from time-series forecasts by{" "}
                <em>{oracles.map((o) => o.label).join(", ")}</em> for independent
                research — not investment advice.
              </p>
              <p className="colophon-meta">
                Printed {formatUpdatedAt(payload.generated_at_utc)} IST
                {payload.elapsed_seconds ? ` · ${payload.elapsed_seconds}s` : ""}
                {payload.devices?.length ? ` · ${payload.devices.length}× T4` : ""}
                {" · "}
                <a
                  href="https://www.tradingview.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Charts by TradingView
                </a>
              </p>
            </footer>
          </>
        )}
      </main>
      <ConsentBanner />
    </div>
  );
}

export default App;
