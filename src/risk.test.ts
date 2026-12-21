import assert from "node:assert/strict";
import test from "node:test";
import { computeAtrRiskPlan } from "./riskMath.ts";
import type { StockPrediction } from "./types.ts";
import type { CandlestickEntry } from "./v3/types.ts";

const sampleStock: StockPrediction = {
  symbol: "RELIANCE",
  name: "Reliance Industries Ltd",
  last_market_date: "2026-12-18",
  last_close: 1000,
  pred_end_close: 1060,
  pred_return_pct: 6.0,
  forecast: [
    { date: "2026-12-21", high: 1020, low: 990, close: 1015 },
    { date: "2026-12-22", high: 1070, low: 1010, close: 1060 },
  ],
};

const sampleCandle: CandlestickEntry = {
  symbol: "RELIANCE",
  name: "Reliance Industries Ltd",
  last_market_date: "2026-12-18",
  last_close: 1000,
  dominant_bias: "bullish",
  patterns: [],
  technicals: {
    trend_10d: "up",
    rsi14: 58,
    ema20_gap_pct: 1.5,
    ema50_gap_pct: 3.0,
    ema20_above_50: true,
    atr14_pct: 2.0,
    vol_ratio20: 1.2,
    ret_5d_pct: 2.5,
    ret_20d_pct: 4.0,
    turnover_20d_cr: 950,
  },
  recent_candles: [],
};

test("computeAtrRiskPlan calculates long stop, R:R, and qty from ATR14", () => {
  // ATR14 = 2.0% -> 20 INR/sh. 1.5x ATR = 30 INR stop -> stop 970, target 1060 (+60) -> R:R = 2.0
  // Capital 100000 * 1% = 1000 INR risk -> floor(1000 / 30) = 33 shares -> 33,000 INR (33%)
  const plan = computeAtrRiskPlan(sampleStock, sampleCandle, 100_000, 1.0, 1.5);
  assert.ok(plan);
  assert.equal(plan.direction, "long");
  assert.equal(plan.atrSource, "atr14");
  assert.equal(plan.stopPrice, 970);
  assert.equal(plan.targetPrice, 1060);
  assert.equal(plan.riskRewardRatio, 2.0);
  assert.equal(plan.suggestedQty, 33);
  assert.equal(plan.positionValueInr, 33_000);
});

test("computeAtrRiskPlan falls back to forecast range estimation when technical ATR absent", () => {
  const plan = computeAtrRiskPlan(sampleStock, null, 100_000, 1.0, 1.5);
  assert.ok(plan);
  assert.equal(plan.atrSource, "forecast-est");
  assert.ok(plan.stopPrice < sampleStock.last_close);
});

test("computeAtrRiskPlan handles bearish direction and invalid inputs cleanly", () => {
  const bear: StockPrediction = {
    ...sampleStock,
    pred_end_close: 940,
    pred_return_pct: -6.0,
  };
  const plan = computeAtrRiskPlan(bear, sampleCandle, 100_000, 1.0, 1.5);
  assert.ok(plan);
  assert.equal(plan.direction, "short");
  assert.equal(plan.stopPrice, 1030);
  assert.equal(plan.riskRewardRatio, 2.0);

  assert.equal(computeAtrRiskPlan(sampleStock, sampleCandle, 0, 1.0, 1.5), null);
});
