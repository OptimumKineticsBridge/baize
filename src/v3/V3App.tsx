import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildStockHitStats,
  evaluateDataHealth,
  fetchByPath,
  fetchCandlesticks,
  fetchIndex,
  fetchLatest,
  fetchScorecard,
  fetchStockHistory,
  fetchXiezhiSnapshot,
  formatINR,
  formatPct,
  formatShortDate,
  formatUpdatedAt,
  getStockTurnoverCr,
  loadWatchlist,
  matchesTechFilter,
  saveWatchlist,
  shortModelName,
  sortStocksByMode,
} from "../api";
import { ConsentBanner } from "../components/ConsentBanner";
import { FreshnessBanner } from "../components/FreshnessBanner";
import { HomeDesk } from "../components/HomeDesk";
import { ModelsPage } from "../components/ModelsPage";
import { OutOfCoverageCard } from "../components/OutOfCoverageCard";
import { RegimePill } from "../components/RegimePill";
import { ScorecardPage } from "../components/ScorecardPage";
import { Sparkline } from "../components/Sparkline";
import type { ModelComparisonRow } from "../components/StockSheet";
import type {
  ModelType,
  ScorecardBundle,
  ScreenIndex,
  ScreenPayload,
  SortMode,
  StockHistoryBundle,
  StockPrediction,
  TechFilterMode,
  TurnoverFloor,
  XiezhiSnapshotBundle,
} from "../types";
import type { CandlestickBundle, CandlestickEntry } from "./types";
import { GuidePage } from "./GuidePage";
import { V3StockPage } from "./V3StockPage";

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

type RouteState =
  | { view: "ledger" }
  | { view: "scorecard" }
  | { view: "models" }
  | { view: "stock"; symbol: string }
  | { view: "guide"; patternId: string | null };

function readRouteFromHash(): RouteState {
  const h = window.location.hash;
  if (h === "#/scorecard") return { view: "scorecard" };
  if (h === "#/models") return { view: "models" };
  const sm = h.match(/^#\/stock\/([A-Za-z0-9&_-]+)$/);
  if (sm) return { view: "stock", symbol: decodeURIComponent(sm[1]).toUpperCase() };
  const gm = h.match(/^#\/guide(?:\/([a-z0-9_]*))?$/i);
  if (gm) return { view: "guide", patternId: gm[1] ? gm[1].toLowerCase() : null };
  return { view: "ledger" };
}

type V3Filter =
  | "all"
  | "patterns"
  | "confluence"
  | "bullish"
  | "bearish"
  | "watchlist";

interface OracleOption {
  id: string;
  label: string;
  type: ModelType;
  path: string;
}

function loadInitialTheme(): "paper" | "ink" {
  try {
    return localStorage.getItem(THEME_KEY) === "ink" ? "ink" : "paper";
  } catch {
    return "paper";
  }
}

export function V3App() {
  const [theme, setTheme] = useState<"paper" | "ink">(loadInitialTheme);
  const [indexData, setIndexData] = useState<ScreenIndex | null>(null);
  const [candlesData, setCandlesData] = useState<CandlestickBundle | null>(null);
  const [selectedModelId, setSelectedModelId] = useState<string>("");
  const [bundleCache, setBundleCache] = useState<Record<string, ScreenPayload>>({});
  const [modelLoadErrors, setModelLoadErrors] = useState<Record<string, string>>({});
  const [scorecard, setScorecard] = useState<ScorecardBundle | null>(null);
  const [stockHistory, setStockHistory] = useState<StockHistoryBundle | null>(null);
  const [xiezhiBundle, setXiezhiBundle] = useState<XiezhiSnapshotBundle | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState<string>("");
  const [filter, setFilter] = useState<V3Filter>("all");
  const [techFilter, setTechFilter] = useState<TechFilterMode>("all");
  const [patternFilter, setPatternFilter] = useState<string>("");
  const [turnoverFloor, setTurnoverFloor] = useState<TurnoverFloor>(loadTurnoverFloor);
  const [sortMode, setSortMode] = useState<SortMode>("return_desc");
  const [watchlist, setWatchlist] = useState<string[]>(() => loadWatchlist());
  const [route, setRoute] = useState<RouteState>(() => readRouteFromHash());
  const activeSymbol = route.view === "stock" ? route.symbol : null;
  const savedScrollY = useRef<number>(0);
  const initRef = useRef(false);

  // Sync full-page Stock Dossier & Field Guide with URL hash (native Back button + shareable URLs)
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

  const openGuide = useCallback((patternId?: string) => {
    if (readRouteFromHash().view === "ledger") {
      savedScrollY.current = window.scrollY;
    }
    window.location.hash = patternId ? `#/guide/${patternId}` : "#/guide";
    setRoute({ view: "guide", patternId: patternId ?? null });
  }, []);

  const openScorecard = useCallback(() => {
    if (readRouteFromHash().view === "ledger") {
      savedScrollY.current = window.scrollY;
    }
    window.location.hash = "#/scorecard";
    setRoute({ view: "scorecard" });
  }, []);

  const openModels = useCallback(() => {
    if (readRouteFromHash().view === "ledger") {
      savedScrollY.current = window.scrollY;
    }
    window.location.hash = "#/models";
    setRoute({ view: "models" });
  }, []);

  const goBack = useCallback(() => {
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
      // ignore
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", theme === "paper" ? "#f3eee3" : "#11100e");
    }
  }, [theme]);

  const loadAll = useCallback(async (bustCache = false) => {
    setLoading(true);
    setError(null);
    const qs = bustCache ? `?t=${Date.now()}` : "";
    try {
      const nextLoadErrors: Record<string, string> = {};
      const [idx, cResp, sc, sh, xz] = await Promise.all([
        fetchIndex(),
        fetchCandlesticks(bustCache).catch((err) => {
          nextLoadErrors.candlesticks =
            err instanceof Error ? err.message : "validation failed";
          return null;
        }),
        fetchScorecard(bustCache),
        fetchStockHistory(bustCache),
        fetchXiezhiSnapshot(bustCache),
      ]);
      setIndexData(idx);
      setCandlesData(cResp);
      setScorecard(sc);
      setStockHistory(sh);
      setXiezhiBundle(xz);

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

      const entries = await Promise.all(
        opts.map(async (opt) => {
          try {
            const p = await fetchByPath(`${opt.path}${qs}`);
            return [opt.id, p] as const;
          } catch (err) {
            nextLoadErrors[opt.id] =
              err instanceof Error ? err.message : "failed to load";
            return null;
          }
        })
      );

      const next: Record<string, ScreenPayload> = {};
      for (const e of entries) {
        if (e) next[e[0]] = e[1];
      }
      if (Object.keys(next).length === 0) {
        next[opts[0].id] = await fetchLatest();
      }
      setModelLoadErrors(nextLoadErrors);
      setSelectedModelId((prev) => {
        if (prev && next[prev]) return prev;
        const firstWorking = opts.find((o) => Boolean(next[o.id]));
        return firstWorking?.id ?? opts[0].id;
      });
      setBundleCache(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load edition.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;
    void loadAll(false);
  }, [loadAll]);

  const oracles = useMemo<OracleOption[]>(() => {
    if (!indexData) return [];
    const list: OracleOption[] = [];
    if (indexData.consensus_path && indexData.models && indexData.models.length > 1) {
      list.push({ id: "consensus", label: "Consensus", type: "consensus", path: indexData.consensus_path });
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

  const activeOracle = oracles.find((o) => o.id === selectedModelId) ?? oracles[0];
  const payload = activeOracle ? bundleCache[activeOracle.id] ?? null : null;
  const activeModelType: ModelType = payload?.model_type ?? activeOracle?.type ?? "ohlc";
  const activeModelLabel = activeOracle?.label ?? "Kronos Base";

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

  const isConfluence = useCallback(
    (s: StockPrediction, info: CandlestickEntry | undefined) => {
      if (!info || info.patterns.length === 0) return false;
      return (
        (info.dominant_bias === "bullish" && s.pred_return_pct > 0) ||
        (info.dominant_bias === "bearish" && s.pred_return_pct < 0)
      );
    },
    []
  );

  const counts = useMemo(() => {
    const rows = payload?.results ?? [];
    let withPat = 0;
    let confluence = 0;
    for (const s of rows) {
      const info = candlesData?.stocks[s.symbol];
      if (info && info.patterns.length > 0) withPat++;
      if (isConfluence(s, info)) confluence++;
    }
    return { withPat, confluence };
  }, [payload, candlesData, isConfluence]);

  const rankBySymbol = useMemo(() => {
    const map = new Map<string, number>();
    (payload?.results ?? []).forEach((s, i) => map.set(s.symbol, i + 1));
    return map;
  }, [payload]);

  const stockBySymbol = useMemo(() => {
    const map = new Map<string, StockPrediction>();
    for (const s of payload?.results ?? []) map.set(s.symbol, s);
    return map;
  }, [payload]);

  const filteredStocks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (payload?.results ?? []).filter((s) => {
      const info = candlesData?.stocks[s.symbol];
      if (turnoverFloor > 0) {
        const tv = getStockTurnoverCr(s, info);
        if (tv === null || tv < turnoverFloor) return false;
      }
      if (filter === "patterns" && !(info && info.patterns.length > 0)) return false;
      if (filter === "confluence" && !isConfluence(s, info)) return false;
      if (filter === "bullish" && s.pred_return_pct <= 0) return false;
      if (filter === "bearish" && s.pred_return_pct >= 0) return false;
      if (filter === "watchlist" && !watchSet.has(s.symbol)) return false;
      if (!matchesTechFilter(techFilter, info)) return false;
      if (patternFilter && !info?.patterns.some((p) => p.name === patternFilter)) {
        return false;
      }
      if (q) {
        const patMatch = info?.patterns.some(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.japanese.toLowerCase().includes(q) ||
            p.kanji.includes(q)
        );
        return (
          s.symbol.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          Boolean(patMatch)
        );
      }
      return true;
    });

    return sortStocksByMode(list, sortMode, candlesData);
  }, [payload, candlesData, turnoverFloor, query, filter, techFilter, patternFilter, sortMode, watchSet, isConfluence]);

  const hitStatsBySymbol = useMemo(
    () => buildStockHitStats(stockHistory, activeOracle?.id ?? "consensus"),
    [stockHistory, activeOracle]
  );

  const activeStock = activeSymbol ? stockBySymbol.get(activeSymbol) ?? null : null;
  const activeCandle = activeSymbol ? candlesData?.stocks[activeSymbol] ?? null : null;
  const activeFilteredIdx = activeSymbol
    ? filteredStocks.findIndex((s) => s.symbol === activeSymbol)
    : -1;
  const prevSymbol =
    activeFilteredIdx > 0 ? filteredStocks[activeFilteredIdx - 1].symbol : null;
  const nextSymbol =
    activeFilteredIdx >= 0 && activeFilteredIdx < filteredStocks.length - 1
      ? filteredStocks[activeFilteredIdx + 1].symbol
      : null;

  const comparisonRows = useMemo<ModelComparisonRow[]>(() => {
    if (!activeSymbol || oracles.length <= 1) return [];
    const rows: ModelComparisonRow[] = [];
    for (const opt of oracles) {
      const match = bundleCache[opt.id]?.results.find((r) => r.symbol === activeSymbol);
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
  }, [activeSymbol, oracles, bundleCache, activeOracle]);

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
            V3 · CANDLESTICK EDITION ·{" "}
            {payload ? formatShortDate(payload.last_market_date).toUpperCase() : "—"}
          </span>

          <div className="utility-actions">
            <button
              type="button"
              className="utility-btn"
              onClick={openScorecard}
              title="Live historical model accuracy"
            >
              SCORECARD
            </button>
            <button
              type="button"
              className="utility-btn"
              onClick={openModels}
              title="How each forecast model and causal gate works"
            >
              MODELS
            </button>
            <button
              type="button"
              className="utility-btn"
              onClick={() => openGuide()}
              title="Learn Japanese candlestick patterns"
            >
              GUIDE
            </button>
            <a className="utility-btn utility-link" href="/baize/">
              ← V2
            </a>
            <button
              type="button"
              className="utility-btn"
              onClick={() => setTheme((t) => (t === "paper" ? "ink" : "paper"))}
            >
              {theme === "paper" ? "INK" : "PAPER"}
            </button>
            <button
              type="button"
              className="utility-btn"
              onClick={() => void loadAll(true)}
              disabled={loading}
              aria-label="Refresh edition"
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
            aria-label="baize v3 home"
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
                baize <sup className="edition-sup">III</sup>
              </a>
            </h1>
            <p className="tagline">
              Japanese candlesticks &amp; forecasts ·{" "}
              <em>classical pattern analysis</em>
            </p>
          </div>
          <div className="masthead-spacer" aria-hidden="true">
            <span className="vertical-note">蜡烛图</span>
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
            <p>Unable to load v3 edition.</p>
            <small>{error}</small>
            <button type="button" className="ink-btn" onClick={() => void loadAll(true)}>
              Reload
            </button>
          </div>
        )}

        {loading && !payload && (
          <div className="loading-sheet" aria-busy="true">
            <p>Reading the candles…</p>
          </div>
        )}

        {route.view === "scorecard" && (
          <ScorecardPage scorecard={scorecard} onBack={goBack} />
        )}

        {route.view === "models" && (
          <ModelsPage
            scorecard={scorecard}
            onBack={goBack}
            onOpenScorecard={openScorecard}
          />
        )}

        {route.view === "guide" && (
          <GuidePage focusPatternId={route.patternId} onBack={goBack} />
        )}

        {route.view === "stock" && payload && summary && activeStock && (
          <V3StockPage
            stock={activeStock}
            candleInfo={activeCandle}
            activeModelId={activeOracle?.id ?? "lgbm-5d"}
            stockHistoryRows={stockHistory?.stocks[activeStock.symbol]?.rows ?? []}
            xiezhiBundle={xiezhiBundle}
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
            onOpenGuide={openGuide}
            onToggleWatch={toggleWatch}
            onSelectModel={(id) => setSelectedModelId(id)}
            onBack={goBack}
          />
        )}

        {route.view === "stock" && payload && !loading && !activeStock && activeSymbol && (
          <OutOfCoverageCard symbol={activeSymbol} onBack={goBack} />
        )}

        {route.view === "ledger" && payload && summary && (
          <>
            <RegimePill regime={indexData?.regime} />
            {/* Nison Signal Board */}
            {candlesData && (
              <section className="nison-board" aria-label="Candlestick signal summary">
                <div className="nison-board-stats">
                  <div>
                    <span className="kicker">Patterns Fired</span>
                    <strong className="board-num">
                      {candlesData.summary.with_patterns}
                      <small> / {candlesData.summary.total_stocks}</small>
                    </strong>
                  </div>
                  <div>
                    <span className="kicker">Bullish Lines</span>
                    <strong className="board-num text-bull">
                      {candlesData.summary.bullish_patterns}
                    </strong>
                  </div>
                  <div>
                    <span className="kicker">Bearish Lines</span>
                    <strong className="board-num text-bear">
                      {candlesData.summary.bearish_patterns}
                    </strong>
                  </div>
                  <div>
                    <span className="kicker">AI + Candle Align</span>
                    <strong className="board-num text-gold">
                      {counts.confluence}
                    </strong>
                  </div>
                </div>

                <div className="pattern-index">
                  <button
                    type="button"
                    className={`pat-chip ${patternFilter === "" ? "active" : ""}`}
                    onClick={() => setPatternFilter("")}
                  >
                    All Patterns
                  </button>
                  {Object.entries(candlesData.summary.pattern_counts).map(
                    ([name, count]) => (
                      <button
                        key={name}
                        type="button"
                        className={`pat-chip ${patternFilter === name ? "active" : ""}`}
                        onClick={() => {
                          setPatternFilter((cur) => (cur === name ? "" : name));
                          setFilter("all");
                        }}
                      >
                        {name} <span>{count}</span>
                      </button>
                    )
                  )}
                </div>
              </section>
            )}

            <section className="breadth-compact">
              <div className="breadth-caption">
                <span className="text-bull">
                  {activeModelLabel}: {summary.bullish_count} Advancing
                </span>
                <span className="breadth-mid">
                  AVG {formatPct(summary.avg_pred_return_pct)}
                </span>
                <span className="text-bear">{summary.bearish_count} Declining</span>
              </div>
              <div className="breadth-track" aria-hidden="true">
                <div
                  className="breadth-fill-bull"
                  style={{ width: `${bullRatio}%` }}
                />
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
                      placeholder="Symbol, company, or pattern (e.g. Hammer, Doji, 锤子线)…"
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
                    <div className="tabs" role="tablist">
                      {(
                        [
                          ["all", `All (${summary.total_stocks})`],
                          ["patterns", `Patterns (${counts.withPat})`],
                          ["confluence", `Confluence (${counts.confluence})`],
                          ["bullish", `Advancing`],
                          ["bearish", `Declining`],
                          ["watchlist", `Pinned (${watchlist.length})`],
                        ] as Array<[V3Filter, string]>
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
                    <p>No issues match this filter combination.</p>
                  </div>
                ) : (
                  <section className="ledger" aria-label="Constituent forecast ledger">
                    <div className="ledger-head" aria-hidden="true">
                      <span>#</span>
                      <span>Issue · Candle Reading</span>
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
                      const info = candlesData?.stocks[stock.symbol];
                      const tech = info?.technicals;
                      const tvCr = getStockTurnoverCr(stock, info);
                      const hitStat = hitStatsBySymbol.get(stock.symbol);
                      const modelCalls =
                        activeModelType === "consensus" && stock.model_calls
                          ? Object.entries(stock.model_calls)
                          : [];
                      const topPat = info?.patterns[0];
                      const aligned = isConfluence(stock, info);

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
                              aria-label={watched ? `Unpin ${stock.symbol}` : `Pin ${stock.symbol}`}
                            >
                              {watched ? "★" : "☆"}
                            </button>
                          </div>

                          <div className="row-issue">
                            <div className="issue-top">
                              <span className="issue-symbol">{stock.symbol}</span>
                              {topPat && (
                                <span className={`pat-badge bias-${topPat.bias}`}>
                                  {topPat.kanji} {topPat.name}
                                </span>
                              )}
                              {aligned && (
                                <span className="confluence-mark" title="AI & Candlestick agree">
                                  ALIGN
                                </span>
                              )}
                            </div>
                            <div className="issue-meta-line">
                              {formatINR(stock.last_close)} →{" "}
                              <span className={isBull ? "text-bull" : "text-bear"}>
                                {formatINR(stock.pred_end_close)}
                              </span>
                              {tech && (
                                <span className="tech-inline">
                                  {" "}
                                  · RSI {tech.rsi14 ?? "—"} ·{" "}
                                  {tech.vol_ratio20}× VOL
                                </span>
                              )}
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
                            <span className={tech && tech.vol_ratio20 >= 1.5 ? "text-bull" : ""}>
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
                              {tech ? formatPct(tech.ema50_gap_pct) : "—"}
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
                Classical Japanese candlestick readings combined with{" "}
                <em>quantitative trend &amp; forecast models</em>. Forecasts for
                research only — not investment advice.
              </p>
              <p className="colophon-meta">
                Updated {formatUpdatedAt(payload.generated_at_utc)} IST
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
