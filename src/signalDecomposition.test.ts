import assert from "node:assert/strict";
import test from "node:test";
import { decomposeSignals } from "./signalDecomposition.ts";
import type { ConsensusCalibration, StockPrediction } from "./types.ts";
import type { CandlestickEntry } from "./v3/types.ts";

const baseStock: StockPrediction = {
  symbol: "INFY",
  name: "Infosys Ltd",
  last_market_date: "2026-12-18",
  last_close: 1800,
  pred_end_close: 1863,
  pred_return_pct: 3.5,
  agreement_dir: "bullish",
  agreement_count: 3,
  model_count: 3,
  model_calls: {
    "lgbm-5d": 3.5,
    "lgbm-3d": 2.4,
    "chronos-2": 1.8,
    "kronos-base": -4.5,
    "chronos-bolt": -1.2,
  },
  forecast: [{ date: "2026-12-21", high: 1875, low: 1795, close: 1863 }],
};

const sampleCalibration: ConsensusCalibration = {
  method: "causal_scorecard_ic",
  included_models: ["lgbm-5d", "lgbm-3d", "chronos-2"],
  weights: { "lgbm-5d": 0.44, "lgbm-3d": 0.46, "chronos-2": 0.1 },
  pruned_models: [
    { id: "kronos-base", reason: "negative Rank IC -0.0485" },
    { id: "chronos-bolt", reason: "IC t-stat +1.39 below gate" },
  ],
};

function makeCandle(overrides: Partial<CandlestickEntry> = {}): CandlestickEntry {
  return {
    symbol: "INFY",
    name: "Infosys Ltd",
    last_market_date: "2026-12-18",
    last_close: 1800,
    dominant_bias: "bullish",
    patterns: [],
    technicals: {
      trend_10d: "up",
      rsi14: 58,
      ema20_gap_pct: 2.1,
      ema50_gap_pct: 4.5,
      ema20_above_50: true,
      atr14_pct: 1.9,
      vol_ratio20: 1.75,
      ret_1d_pct: 1.4,
      ret_5d_pct: 3.0,
      ret_20d_pct: 5.2,
    },
    recent_candles: [],
    ...overrides,
  };
}

test("decomposeSignals classifies multi-pillar bullish agreement without false conflict from pruned models", () => {
  const res = decomposeSignals({
    stock: baseStock,
    rank: 15,
    totalStocks: 450,
    candleInfo: makeCandle({
      patterns: [
        {
          id: "cdlengulfing",
          name: "Engulfing",
          japanese: "Tsutsumi",
          kanji: "吞没",
          bias: "bullish",
          candles: 2,
          strength: 3,
          note: "Real body engulfs prior candle.",
        },
      ],
    }),
    calibration: sampleCalibration,
  });

  assert.equal(res.status, "aligned");
  assert.equal(res.statusLabel, "ALIGNED BULLISH");
  assert.equal(res.bullCount, 4);
  assert.equal(res.bearCount, 0);
  assert.equal(res.conflicts.length, 0);
  assert.match(res.modelNote ?? "", /kronos-base/);
  assert.equal(res.pillars.length, 4);
});

test("decomposeSignals highlights conflict when bullish model forecast meets bearish candle and downtrend", () => {
  const c = makeCandle({
    dominant_bias: "bearish",
    patterns: [
      {
        id: "cdleveningstar",
        name: "Evening Star",
        japanese: "Yoi-no-Myojo",
        kanji: "黄昏星",
        bias: "bearish",
        candles: 3,
        strength: 3,
        note: "Bearish top reversal.",
      },
    ],
    technicals: {
      trend_10d: "down",
      rsi14: 48,
      ema20_gap_pct: -2.5,
      ema50_gap_pct: -5.0,
      ema20_above_50: false,
      atr14_pct: 2.1,
      vol_ratio20: 1.9,
      ret_1d_pct: -1.8,
      ret_5d_pct: -3.2,
      ret_20d_pct: -6.0,
    },
  });

  const res = decomposeSignals({
    stock: baseStock,
    rank: 20,
    totalStocks: 450,
    candleInfo: c,
  });

  assert.equal(res.status, "conflict");
  assert.equal(res.statusLabel, "SIGNAL CONFLICT");
  assert.equal(res.bullCount, 1);
  assert.equal(res.bearCount, 3);
  assert.ok(res.conflicts.length >= 3);
  assert.ok(res.conflicts.some((msg) => msg.includes("Model Forecast") && msg.includes("Validated Pattern")));
});

test("decomposeSignals treats unconfirmed low-edge Doji without volume spike as neutral", () => {
  const c = makeCandle({
    patterns: [
      {
        id: "cdldoji",
        name: "Doji",
        japanese: "Doji",
        kanji: "十字星",
        bias: "bullish",
        candles: 1,
        strength: 1,
        note: "Indecision session.",
      },
    ],
    technicals: {
      trend_10d: "sideways",
      rsi14: 50,
      ema20_gap_pct: 0.2,
      ema50_gap_pct: 0.4,
      ema20_above_50: true,
      atr14_pct: 1.5,
      vol_ratio20: 0.9,
      ret_1d_pct: 0.1,
      ret_5d_pct: 0.2,
      ret_20d_pct: 0.5,
    },
  });

  const res = decomposeSignals({
    stock: baseStock,
    rank: 100,
    totalStocks: 450,
    candleInfo: c,
    calibration: sampleCalibration,
  });

  assert.equal(res.status, "mixed");
  assert.equal(res.statusLabel, "SINGLE / UNCONFIRMED");
  const patPillar = res.pillars.find((p) => p.id === "pattern");
  assert.equal(patPillar?.direction, "neutral");
});

test("decomposeSignals flags intra-cohort model split even without candlestick conflicts", () => {
  const splitStock: StockPrediction = {
    ...baseStock,
    agreement_dir: "split",
    agreement_count: 2,
    model_count: 3,
    model_calls: {
      "lgbm-5d": 2.8,
      "lgbm-3d": 1.6,
      "chronos-2": -1.4,
    },
  };

  const res = decomposeSignals({
    stock: splitStock,
    rank: 40,
    totalStocks: 450,
    candleInfo: null,
  });

  assert.equal(res.status, "conflict");
  assert.ok(res.conflicts.some((c) => c.includes("Calibrated models disagree")));
});
