export interface NisonPattern {
  id: string;
  name: string;
  japanese: string;
  kanji: string;
  bias: "bullish" | "bearish" | "neutral";
  candles: number;
  strength: number;
  note: string;
}

export interface ActualCandle {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface StockTechnicals {
  trend_10d: "up" | "down" | "sideways";
  rsi14: number | null;
  macd_hist?: number | null;
  adx14?: number | null;
  bb_pct?: number | null;
  stoch_k?: number | null;
  ema20_gap_pct: number;
  ema50_gap_pct: number;
  ema20_above_50: boolean;
  atr14_pct: number | null;
  atr20_pct?: number | null;
  vol_ratio20: number;
  ret_1d_pct?: number;
  ret_5d_pct: number;
  ret_20d_pct: number;
  turnover_20d_cr?: number | null;
}

export interface CandlestickEntry {
  symbol: string;
  name: string;
  last_market_date: string;
  last_close: number;
  dominant_bias: "bullish" | "bearish" | "neutral";
  patterns: NisonPattern[];
  technicals: StockTechnicals;
  recent_candles: ActualCandle[];
}

export interface CandlestickBundle {
  schema_version: number;
  generated_at_utc: string;
  last_market_date: string;
  reference: string;
  elapsed_seconds: number;
  summary: {
    total_stocks: number;
    with_patterns: number;
    bullish_patterns: number;
    bearish_patterns: number;
    pattern_counts: Record<string, number>;
  };
  stocks: Record<string, CandlestickEntry>;
}
