export interface ForecastDay {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface StockPrediction {
  symbol: string;
  name: string;
  last_market_date: string;
  last_close: number;
  pred_end_close: number;
  pred_return_pct: number;
  forecast: ForecastDay[];
}

export interface ScreenSummary {
  total_stocks: number;
  bullish_count: number;
  bearish_count: number;
  avg_pred_return_pct: number;
  top_gainers: string[];
  top_losers: string[];
}

export interface ScreenPayload {
  schema_version: number;
  generated_at_utc: string;
  last_market_date: string;
  universe: string;
  model: string;
  pred_len: number;
  elapsed_seconds?: number;
  devices?: string[];
  summary: ScreenSummary;
  results: StockPrediction[];
  errors: Array<{ symbol: string; error: string }>;
}

export interface ScreenIndex {
  schema_version: number;
  latest_market_date: string;
  generated_at_utc: string;
  universe: string;
  model: string;
  pred_len: number;
  summary: ScreenSummary;
  latest_path: string;
  history_count: number;
  history_dates: string[];
}

export type FilterMode = "all" | "bullish" | "bearish" | "watchlist";
export type SortMode = "return_desc" | "return_asc" | "symbol_asc" | "range_desc";
