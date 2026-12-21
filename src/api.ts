import {
  parseCandlestickBundle,
  parseScorecardBundle,
  parseScreenIndex,
  parseScreenPayload,
  parseStockHistoryBundle,
} from "./schema";
import type {
  DataHealthWarning,
  ScorecardBundle,
  ScreenIndex,
  ScreenPayload,
  StockHistoryBundle,
  StockPrediction,
} from "./types";
import type { CandlestickBundle, CandlestickEntry } from "./v3/types";

const REPO_RAW_BASE =
  "https://raw.githubusercontent.com/nabhat/tradingmaster-data/main";
const WATCHLIST_KEY = "baize:watchlist:v1";

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} loading ${url}`);
  }
  return res.json();
}

export async function fetchIndex(): Promise<ScreenIndex> {
  return parseScreenIndex(await fetchJson(`${REPO_RAW_BASE}/data/index.json`));
}

export async function fetchCandlesticks(
  bustCache = false
): Promise<CandlestickBundle | null> {
  const qs = bustCache ? `?t=${Date.now()}` : "";
  const res = await fetch(`${REPO_RAW_BASE}/data/candlesticks.json${qs}`, {
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} loading candlesticks.json`);
  }
  return parseCandlestickBundle(await res.json());
}

export async function fetchScorecard(
  bustCache = false
): Promise<ScorecardBundle | null> {
  const qs = bustCache ? `?t=${Date.now()}` : "";
  try {
    const res = await fetch(`${REPO_RAW_BASE}/data/scorecard.json${qs}`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return parseScorecardBundle(await res.json());
  } catch {
    return null;
  }
}

export async function fetchStockHistory(
  bustCache = false
): Promise<StockHistoryBundle | null> {
  const qs = bustCache ? `?t=${Date.now()}` : "";
  try {
    const res = await fetch(`${REPO_RAW_BASE}/data/stock_history.json${qs}`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    return parseStockHistoryBundle(await res.json());
  } catch {
    return null;
  }
}

export function getStockTurnoverCr(
  stock: StockPrediction,
  candleInfo?: CandlestickEntry | null
): number | null {
  if (typeof stock.turnover_cr === "number" && Number.isFinite(stock.turnover_cr)) {
    return stock.turnover_cr;
  }
  const t = candleInfo?.technicals?.turnover_20d_cr;
  return typeof t === "number" && Number.isFinite(t) ? t : null;
}

export function evaluateDataHealth(
  indexData: ScreenIndex | null,
  payload: ScreenPayload | null,
  candlesInfo?: { last_market_date?: string } | null,
  modelLoadErrors?: Record<string, string>
): DataHealthWarning[] {
  const warnings: DataHealthWarning[] = [];

  if (modelLoadErrors && Object.keys(modelLoadErrors).length > 0) {
    const detail = Object.entries(modelLoadErrors)
      .map(([k, msg]) => `${k} (${msg})`)
      .join("; ");
    warnings.push({
      id: "model-load-errors",
      severity: "error",
      message: `Isolated bundle error: ${detail}. Other verified models remain available.`,
    });
  }

  if (!indexData) return warnings;

  const modelErrors = indexData.model_errors
    ? Object.entries(indexData.model_errors)
    : [];
  if (modelErrors.length > 0) {
    const names = modelErrors.map(([k]) => k).join(", ");
    warnings.push({
      id: "model-errors",
      severity: "error",
      message: `Partial run: ${names} failed during generation and was omitted.`,
    });
  }

  if (
    candlesInfo?.last_market_date &&
    indexData.latest_market_date &&
    candlesInfo.last_market_date !== indexData.latest_market_date
  ) {
    warnings.push({
      id: "date-mismatch",
      severity: "warn",
      message: `Candlestick snapshot (${candlesInfo.last_market_date}) differs from forecast edition (${indexData.latest_market_date}).`,
    });
  }

  if (
    payload &&
    indexData.latest_market_date &&
    payload.last_market_date &&
    payload.last_market_date !== indexData.latest_market_date
  ) {
    warnings.push({
      id: "model-stale",
      severity: "warn",
      message: `${payload.model_label ?? payload.model} edition is from ${payload.last_market_date} (index is ${indexData.latest_market_date}).`,
    });
  }

  if (
    indexData.universe === "nifty500" &&
    indexData.summary?.total_stocks > 0 &&
    indexData.summary.total_stocks < 400
  ) {
    warnings.push({
      id: "low-coverage",
      severity: "warn",
      message: `Reduced Nifty 500 coverage: ${indexData.summary.total_stocks} stocks met the history threshold.`,
    });
  }

  if (indexData.latest_market_date) {
    const latestMs = Date.parse(`${indexData.latest_market_date}T00:00:00Z`);
    if (!Number.isNaN(latestMs)) {
      const ageDays = Math.floor((Date.now() - latestMs) / 86_400_000);
      if (ageDays >= 5) {
        warnings.push({
          id: "stale-edition",
          severity: "warn",
          message: `Market data is ${ageDays} days old (${indexData.latest_market_date}). Check workflow status if NSE sessions were open.`,
        });
      }
    }
  }

  return warnings;
}

export async function fetchByPath(repoRelativePath: string): Promise<ScreenPayload> {
  const clean = repoRelativePath.replace(/^\/+/, "");
  return parseScreenPayload(await fetchJson(`${REPO_RAW_BASE}/${clean}`), clean);
}

export async function fetchLatest(): Promise<ScreenPayload> {
  return fetchByPath("data/latest.json");
}

export function fetchModelHistory(
  modelId: string,
  date: string,
  isLegacySingleModel: boolean
): Promise<ScreenPayload> {
  if (isLegacySingleModel) {
    return fetchByPath(`data/history/${date}.json`);
  }
  return fetchByPath(`data/models/${modelId}/history/${date}.json`);
}

export function loadWatchlist(): string[] {
  try {
    const raw = localStorage.getItem(WATCHLIST_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function saveWatchlist(symbols: string[]): void {
  try {
    localStorage.setItem(WATCHLIST_KEY, JSON.stringify(symbols));
  } catch {
    // Ignore storage errors
  }
}

const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

export function formatINR(value: number): string {
  return inrFormatter.format(value);
}

export function formatPct(value: number): string {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(2)}%`;
}

export function formatShortDate(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

export function formatUpdatedAt(isoTimestamp: string): string {
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return isoTimestamp;
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
    hour12: true,
  });
}

export function computeProjectedRangePct(stock: StockPrediction): number {
  if (!stock.forecast.length || stock.last_close <= 0) return 0;
  const maxHigh = Math.max(...stock.forecast.map((d) => d.high));
  const minLow = Math.min(...stock.forecast.map((d) => d.low));
  return ((maxHigh - minLow) / stock.last_close) * 100;
}

export function shortModelName(model: string): string {
  const parts = model.split("/");
  return parts[parts.length - 1] || model;
}
