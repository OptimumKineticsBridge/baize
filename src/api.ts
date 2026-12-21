import type { ScreenIndex, ScreenPayload, StockPrediction } from "./types";

const DATA_BASE_URL =
  "https://raw.githubusercontent.com/nabhat/tradingmaster-data/main/data";
const WATCHLIST_KEY = "baize:watchlist:v1";

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} loading ${url}`);
  }
  return (await res.json()) as T;
}

export function fetchIndex(): Promise<ScreenIndex> {
  return fetchJson<ScreenIndex>(`${DATA_BASE_URL}/index.json`);
}

export function fetchLatest(): Promise<ScreenPayload> {
  return fetchJson<ScreenPayload>(`${DATA_BASE_URL}/latest.json`);
}

export function fetchHistory(date: string): Promise<ScreenPayload> {
  return fetchJson<ScreenPayload>(`${DATA_BASE_URL}/history/${date}.json`);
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
    // Ignore storage quota / privacy mode errors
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
