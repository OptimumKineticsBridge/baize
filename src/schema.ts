import type {
  ConfluenceScorecard,
  ForecastDay,
  MarketRegime,
  ModelMeta,
  ModelType,
  ScorecardBundle,
  ScreenIndex,
  ScreenPayload,
  ScreenSummary,
  StockHistoryBundle,
  StockPrediction,
  XiezhiSnapshotBundle,
  XiezhiStockSnapshot,
} from "./types";
import type { CandlestickBundle, CandlestickEntry } from "./v3/types";

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function isFiniteNum(val: unknown): val is number {
  return typeof val === "number" && Number.isFinite(val);
}

function isNonEmptyStr(val: unknown): val is string {
  return typeof val === "string" && val.trim().length > 0;
}

function isModelType(val: unknown): val is ModelType {
  return (
    val === "ohlc" ||
    val === "quantile" ||
    val === "tabular" ||
    val === "consensus"
  );
}

function isSummary(val: unknown): val is ScreenSummary {
  if (!isRecord(val)) return false;
  return (
    isFiniteNum(val.total_stocks) &&
    isFiniteNum(val.bullish_count) &&
    isFiniteNum(val.bearish_count) &&
    isFiniteNum(val.avg_pred_return_pct) &&
    Array.isArray(val.top_gainers) &&
    Array.isArray(val.top_losers)
  );
}

function isForecastDay(val: unknown): val is ForecastDay {
  if (!isRecord(val)) return false;
  return (
    isNonEmptyStr(val.date) &&
    isFiniteNum(val.high) &&
    isFiniteNum(val.low) &&
    isFiniteNum(val.close)
  );
}

function isStockPrediction(val: unknown): val is StockPrediction {
  if (!isRecord(val)) return false;
  return (
    isNonEmptyStr(val.symbol) &&
    typeof val.name === "string" &&
    isNonEmptyStr(val.last_market_date) &&
    isFiniteNum(val.last_close) &&
    isFiniteNum(val.pred_end_close) &&
    isFiniteNum(val.pred_return_pct) &&
    Array.isArray(val.forecast) &&
    val.forecast.every(isForecastDay)
  );
}

function isRegime(val: unknown): val is MarketRegime {
  if (!isRecord(val)) return false;
  if (!isNonEmptyStr(val.label) || !isRecord(val.nifty50) || !isRecord(val.breadth) || !isRecord(val.volatility)) {
    return false;
  }
  return (
    isFiniteNum(val.nifty50.close) &&
    isFiniteNum(val.nifty50.ema50) &&
    isFiniteNum(val.nifty50.ema200) &&
    isFiniteNum(val.breadth.pct_advancing) &&
    isFiniteNum(val.breadth.pct_above_ema50) &&
    isFiniteNum(val.volatility.median_atr20_pct)
  );
}

function isModelMeta(val: unknown): val is ModelMeta {
  if (!isRecord(val)) return false;
  return (
    isNonEmptyStr(val.id) &&
    isNonEmptyStr(val.label) &&
    isModelType(val.type) &&
    isNonEmptyStr(val.path)
  );
}

export class SchemaValidationError extends Error {
  readonly target: string;

  constructor(target: string, reason: string) {
    super(`Invalid ${target} payload: ${reason}`);
    this.name = "SchemaValidationError";
    this.target = target;
  }
}

export function parseScreenIndex(raw: unknown): ScreenIndex {
  if (!isRecord(raw)) {
    throw new SchemaValidationError("index.json", "root must be an object");
  }
  if (!isNonEmptyStr(raw.latest_market_date)) {
    throw new SchemaValidationError("index.json", "missing latest_market_date");
  }
  if (!isNonEmptyStr(raw.model)) {
    throw new SchemaValidationError("index.json", "missing model");
  }
  if (!isSummary(raw.summary)) {
    throw new SchemaValidationError("index.json", "invalid summary object");
  }
  if (raw.models !== undefined) {
    if (!Array.isArray(raw.models) || !raw.models.every(isModelMeta)) {
      throw new SchemaValidationError("index.json", "invalid models manifest");
    }
  }
  if (raw.regime !== undefined && !isRegime(raw.regime)) {
    throw new SchemaValidationError("index.json", "malformed regime snapshot");
  }
  return raw as unknown as ScreenIndex;
}

export function parseScreenPayload(raw: unknown, label = "model bundle"): ScreenPayload {
  if (!isRecord(raw)) {
    throw new SchemaValidationError(label, "root must be an object");
  }
  if (!isNonEmptyStr(raw.last_market_date)) {
    throw new SchemaValidationError(label, "missing last_market_date");
  }
  if (!isNonEmptyStr(raw.model)) {
    throw new SchemaValidationError(label, "missing model identifier");
  }
  if (!isSummary(raw.summary)) {
    throw new SchemaValidationError(label, "invalid summary block");
  }
  if (!Array.isArray(raw.results)) {
    throw new SchemaValidationError(label, "results must be an array");
  }
  if (!raw.results.every(isStockPrediction)) {
    throw new SchemaValidationError(label, "one or more stock rows failed validation");
  }
  return raw as unknown as ScreenPayload;
}

export function parseCandlestickBundle(raw: unknown): CandlestickBundle {
  if (!isRecord(raw)) {
    throw new SchemaValidationError("candlesticks.json", "root must be an object");
  }
  if (!isNonEmptyStr(raw.last_market_date)) {
    throw new SchemaValidationError("candlesticks.json", "missing last_market_date");
  }
  if (!isRecord(raw.stocks)) {
    throw new SchemaValidationError("candlesticks.json", "stocks must be a symbol map");
  }
  for (const [sym, entry] of Object.entries(raw.stocks)) {
    if (!isRecord(entry) || !Array.isArray(entry.patterns) || !isRecord(entry.technicals)) {
      throw new SchemaValidationError("candlesticks.json", `malformed entry for ${sym}`);
    }
    const typed = entry as unknown as CandlestickEntry;
    if (!isFiniteNum(typed.last_close)) {
      throw new SchemaValidationError("candlesticks.json", `missing last_close for ${sym}`);
    }
  }
  return raw as unknown as CandlestickBundle;
}

const CONFLUENCE_COHORTS = [
  "ALIGNED BULLISH",
  "SINGLE / UNCONFIRMED",
  "SIGNAL CONFLICT",
  "ALIGNED BEARISH",
] as const;

function isOptionalFiniteNum(val: unknown): val is number | null | undefined {
  return val === null || val === undefined || isFiniteNum(val);
}

function isConfluenceCohortMetrics(val: unknown): boolean {
  if (!isRecord(val)) return false;
  return (
    isFiniteNum(val.n_dates_present) &&
    isFiniteNum(val.n_obs) &&
    isFiniteNum(val.avg_names_per_day) &&
    isOptionalFiniteNum(val.mean_ret_pct) &&
    isOptionalFiniteNum(val.excess_vs_univ_pct) &&
    isOptionalFiniteNum(val.hit_rate_pct)
  );
}

function isConfluenceWindowSummary(val: unknown): boolean {
  if (!isRecord(val)) return false;
  if (
    !isFiniteNum(val.n_dates) ||
    !isOptionalFiniteNum(val.aligned_spread_pct) ||
    !isOptionalFiniteNum(val.aligned_excess_spread_pct) ||
    !isRecord(val.cohorts)
  ) {
    return false;
  }
  const cohorts = val.cohorts;
  return CONFLUENCE_COHORTS.every((k) => isConfluenceCohortMetrics(cohorts[k]));
}

function parseConfluenceScorecard(raw: unknown): ConfluenceScorecard | null {
  if (!isRecord(raw)) return null;
  if (
    !isFiniteNum(raw.horizon) ||
    !Array.isArray(raw.settled_dates) ||
    !raw.settled_dates.every((d) => isNonEmptyStr(d)) ||
    !isConfluenceWindowSummary(raw)
  ) {
    return null;
  }
  if (raw.windows !== undefined && raw.windows !== null) {
    if (!isRecord(raw.windows)) return null;
    for (const key of ["30d", "90d", "all"] as const) {
      const w = raw.windows[key];
      if (w !== undefined && w !== null && !isConfluenceWindowSummary(w)) {
        return null;
      }
    }
  }
  return raw as unknown as ConfluenceScorecard;
}

export function parseScorecardBundle(raw: unknown): ScorecardBundle | null {
  if (!isRecord(raw)) return null;
  if (!isRecord(raw.models) || !Array.isArray(raw.pending_dates)) return null;
  const parsed = { ...(raw as unknown as ScorecardBundle) };
  if (raw.confluence !== undefined && raw.confluence !== null) {
    parsed.confluence = parseConfluenceScorecard(raw.confluence);
  } else {
    parsed.confluence = null;
  }
  return parsed;
}

export function parseStockHistoryBundle(raw: unknown): StockHistoryBundle | null {
  if (!isRecord(raw)) return null;
  if (!isRecord(raw.stocks) || !Array.isArray(raw.dates)) return null;
  return raw as unknown as StockHistoryBundle;
}

/** Validate live Xiezhi universe snapshot JSON without failing on isolated bad rows. */
export function parseXiezhiSnapshotBundle(raw: unknown): XiezhiSnapshotBundle | null {
  if (!isRecord(raw) || !isRecord(raw.universe_snapshot)) return null;
  const stocks: Record<string, XiezhiStockSnapshot> = {};
  for (const [sym, entry] of Object.entries(raw.universe_snapshot)) {
    if (!isRecord(entry) || !isFiniteNum(entry.confidence)) continue;
    stocks[sym.trim().toUpperCase()] = {
      sector: isNonEmptyStr(entry.sector) ? entry.sector : undefined,
      asset_class: isNonEmptyStr(entry.asset_class) ? entry.asset_class : undefined,
      close: isFiniteNum(entry.close) ? entry.close : undefined,
      confidence: entry.confidence,
      ann_vol_pct: isFiniteNum(entry.ann_vol_pct) ? entry.ann_vol_pct : undefined,
      stop_pct: isFiniteNum(entry.stop_pct) ? entry.stop_pct : undefined,
      turnover_20d_cr: isFiniteNum(entry.turnover_20d_cr) ? entry.turnover_20d_cr : undefined,
    };
  }
  const r = isRecord(raw.regime) ? raw.regime : null;
  const regime =
    r &&
    isNonEmptyStr(r.status) &&
    isFiniteNum(r.strict_throttle) &&
    typeof r.index_above_ema100 === "boolean" &&
    isFiniteNum(r.breadth_above_ema50_pct)
      ? {
          status: r.status,
          strict_throttle: r.strict_throttle,
          index_above_ema100: r.index_above_ema100,
          breadth_above_ema50_pct: r.breadth_above_ema50_pct,
        }
      : null;

  return {
    last_market_date: isNonEmptyStr(raw.last_market_date) ? raw.last_market_date : null,
    regime,
    stocks,
  };
}
