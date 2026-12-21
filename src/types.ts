export interface ForecastDay {
  date: string;
  open?: number;
  high: number;
  low: number;
  close: number;
  p10?: number;
  p50?: number;
  p90?: number;
}

export type ModelType = "ohlc" | "quantile" | "consensus";

export interface StockPrediction {
  symbol: string;
  name: string;
  last_market_date: string;
  last_close: number;
  pred_end_close: number;
  pred_return_pct: number;
  agreement_dir?: "bullish" | "bearish" | "split";
  agreement_count?: number;
  model_count?: number;
  model_calls?: Record<string, number>;
  forecast: ForecastDay[];
}

export interface ScreenSummary {
  total_stocks: number;
  bullish_count: number;
  bearish_count: number;
  unanimous_count?: number;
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
  model_id?: string;
  model_label?: string;
  model_type?: ModelType;
  model_ids?: string[];
  pred_len: number;
  elapsed_seconds?: number;
  devices?: string[];
  summary: ScreenSummary;
  results: StockPrediction[];
  errors: Array<{ symbol: string; error: string }>;
}

export interface ModelMeta {
  id: string;
  label: string;
  repo: string;
  type: ModelType;
  path: string;
  history_prefix?: string;
  elapsed_seconds?: number;
  summary: ScreenSummary;
}

export interface ScreenIndex {
  schema_version: number;
  latest_market_date: string;
  generated_at_utc: string;
  universe: string;
  model: string;
  primary_model_id?: string;
  pred_len: number;
  elapsed_seconds?: number;
  devices?: string[];
  summary: ScreenSummary;
  consensus_summary?: ScreenSummary;
  consensus_path?: string;
  models?: ModelMeta[];
  model_errors?: Record<string, string>;
  latest_path: string;
  history_count: number;
  history_dates: string[];
}

export type FilterMode = "all" | "bullish" | "bearish" | "agree" | "watchlist";
export type SortMode = "return_desc" | "return_asc" | "symbol_asc" | "range_desc";
