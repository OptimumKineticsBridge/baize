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

export type ModelType = "ohlc" | "quantile" | "consensus" | "tabular";

export interface StockPrediction {
  symbol: string;
  name: string;
  last_market_date: string;
  last_close: number;
  pred_end_close: number;
  pred_return_pct: number;
  turnover_cr?: number;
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

export interface PrunedModelInfo {
  id: string;
  reason: string;
  n_dates?: number;
  mean_rank_ic?: number | null;
  ic_t?: number | null;
}

export interface ConsensusCalibration {
  method: string;
  included_models: string[];
  weights: Record<string, number>;
  pruned_models: PrunedModelInfo[];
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
  all_model_ids?: string[];
  calibration?: ConsensusCalibration;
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

export interface MarketRegime {
  label:
    | "Strong Bullish"
    | "Weak Bullish"
    | "Sideways"
    | "Weak Bearish"
    | "Strong Bearish"
    | string;
  tone: "bullish" | "neutral" | "bearish";
  score: number;
  as_of?: string;
  nifty50: {
    close: number;
    ema50: number;
    ema200: number;
    vs_ema50_pct: number;
    vs_ema200_pct: number;
  };
  breadth: {
    pct_advancing: number;
    pct_above_ema50: number;
  };
  volatility: {
    median_atr20_pct: number;
    label: "Calm" | "Normal" | "High" | string;
  };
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
  consensus_calibration?: ConsensusCalibration;
  consensus_path?: string;
  models?: ModelMeta[];
  model_errors?: Record<string, string>;
  latest_path: string;
  history_count: number;
  history_dates: string[];
  regime?: MarketRegime;
}

export type TurnoverFloor = 0 | 10 | 25;

export type FilterMode = "all" | "bullish" | "bearish" | "agree" | "watchlist";
export type TechFilterMode =
  | "all"
  | "oversold"
  | "overbought"
  | "trending"
  | "vol_surge"
  | "patterns";
export type SortMode =
  | "return_desc"
  | "return_asc"
  | "symbol_asc"
  | "range_desc"
  | "vol_desc"
  | "adx_desc"
  | "rsi_asc"
  | "turnover_desc";

export interface ScorecardWindow {
  n_dates: number;
  avg_stocks: number;
  mean_rank_ic: number | null;
  ic_t: number | null;
  hit_rate_pct: number | null;
  bull_hit_pct: number | null;
  bear_hit_pct: number | null;
  mae_pct: number | null;
  rmse_pct: number | null;
  top_k_ret_pct: number | null;
  universe_ret_pct: number | null;
  excess_top_k_pct: number | null;
  spread_pct: number | null;
}

export interface ScorecardHistoryRow {
  pred_date: string;
  settle_date: string;
  horizon: number;
  n_stocks: number;
  top_k: number;
  rank_ic: number | null;
  hit_rate_pct: number | null;
  bull_hit_pct: number | null;
  bear_hit_pct: number | null;
  mae_pct: number;
  rmse_pct: number;
  top_k_ret_pct: number;
  bot_k_ret_pct: number;
  spread_pct: number;
  universe_ret_pct: number;
  excess_top_k_pct: number;
}

export interface ScorecardModel {
  id: string;
  label: string;
  horizon: number;
  windows: {
    "30d": ScorecardWindow | null;
    "90d": ScorecardWindow | null;
    all: ScorecardWindow | null;
  };
  history: ScorecardHistoryRow[];
}

export type ConfluenceCohortName =
  | "ALIGNED BULLISH"
  | "SINGLE / UNCONFIRMED"
  | "SIGNAL CONFLICT"
  | "ALIGNED BEARISH";

export interface ConfluenceCohortMetrics {
  n_dates_present: number;
  n_obs: number;
  avg_names_per_day: number;
  mean_ret_pct: number | null;
  excess_vs_univ_pct: number | null;
  hit_rate_pct: number | null;
}

export interface ConfluenceWindowSummary {
  n_dates: number;
  aligned_spread_pct: number | null;
  aligned_excess_spread_pct: number | null;
  cohorts: Record<ConfluenceCohortName, ConfluenceCohortMetrics>;
}

export interface ConfluenceScorecard extends ConfluenceWindowSummary {
  horizon: number;
  settled_dates: string[];
  windows?: {
    "30d": ConfluenceWindowSummary | null;
    "90d": ConfluenceWindowSummary | null;
    all: ConfluenceWindowSummary | null;
  };
}

export interface ScorecardBundle {
  schema_version: number;
  generated_at_utc: string;
  last_market_date: string | null;
  universe: string;
  settled_dates_count: number;
  pending_dates: string[];
  models: Record<string, ScorecardModel>;
  confluence?: ConfluenceScorecard | null;
}

export interface DataHealthWarning {
  id: string;
  severity: "warn" | "error";
  message: string;
}

export interface StockHistoryRow {
  d: string;
  e: number;
  s3?: string;
  c3?: number;
  a3?: number;
  s5?: string;
  c5?: number;
  a5?: number;
  p: Record<string, number>;
}

export interface StockHistoryBundle {
  schema_version: number;
  generated_at_utc: string;
  last_market_date: string | null;
  models: string[];
  dates: string[];
  stocks: Record<string, { rows: StockHistoryRow[] }>;
}

export interface XiezhiStockSnapshot {
  sector?: string;
  asset_class?: string;
  close?: number;
  confidence: number;
  ann_vol_pct?: number;
  stop_pct?: number;
  turnover_20d_cr?: number;
}

export interface XiezhiSnapshotBundle {
  last_market_date: string | null;
  regime: {
    status: string;
    strict_throttle: number;
    index_above_ema100: boolean;
    breadth_above_ema50_pct: number;
  } | null;
  stocks: Record<string, XiezhiStockSnapshot>;
}
