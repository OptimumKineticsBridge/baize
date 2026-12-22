import assert from "node:assert/strict";
import test from "node:test";
import { tradingViewChartUrl } from "./chartUrl.ts";
import {
  parseCandlestickBundle,
  parseScorecardBundle,
  parseScreenIndex,
  parseScreenPayload,
  parseStockHistoryBundle,
  parseXiezhiSnapshotBundle,
  SchemaValidationError,
} from "./schema.ts";

const validSummary = {
  total_stocks: 1,
  bullish_count: 1,
  bearish_count: 0,
  avg_pred_return_pct: 1.5,
  top_gainers: ["RELIANCE"],
  top_losers: ["TCS"],
};

test("parseScreenIndex accepts v2 index with regime snapshot", () => {
  const idx = parseScreenIndex({
    schema_version: 2,
    latest_market_date: "2026-12-18",
    generated_at_utc: "2026-12-18T11:00:00Z",
    universe: "nifty500",
    model: "lgbm-5d",
    pred_len: 5,
    summary: validSummary,
    models: [
      {
        id: "lgbm-5d",
        label: "LGBM 5D",
        repo: "lgbm-5d",
        type: "tabular",
        path: "data/models/lgbm-5d/latest.json",
        summary: validSummary,
      },
    ],
    regime: {
      label: "Weak Bullish",
      tone: "bullish",
      score: 2,
      nifty50: {
        close: 25728.55,
        ema50: 24954.55,
        ema200: 24503.34,
        vs_ema50_pct: 3.1,
        vs_ema200_pct: 5.0,
      },
      breadth: { pct_advancing: 56.5, pct_above_ema50: 51.0 },
      volatility: { median_atr20_pct: 2.99, label: "Normal" },
    },
    latest_path: "data/latest.json",
    history_count: 5,
    history_dates: ["2026-12-18"],
  });
  assert.equal(idx.regime?.label, "Weak Bullish");
});

test("parseScreenIndex rejects malformed root and bad regime", () => {
  assert.throws(() => parseScreenIndex(null), SchemaValidationError);
  assert.throws(
    () =>
      parseScreenIndex({
        latest_market_date: "2026-12-18",
        model: "lgbm-5d",
        summary: validSummary,
        regime: { label: "Bullish", nifty50: {} },
      }),
    SchemaValidationError
  );
});

test("parseScreenPayload supports legacy v1 single-model and consensus bundles", () => {
  const legacy = parseScreenPayload({
    generated_at_utc: "2026-01-01T11:00:00Z",
    last_market_date: "2026-01-01",
    model: "NeoQuasar/Kronos-base",
    pred_len: 5,
    summary: validSummary,
    results: [
      {
        symbol: "RELIANCE",
        name: "Reliance Industries Ltd",
        last_market_date: "2026-01-01",
        last_close: 1300,
        pred_end_close: 1320,
        pred_return_pct: 1.54,
        forecast: [{ date: "2026-01-02", high: 1330, low: 1295, close: 1320 }],
      },
    ],
  });
  assert.equal(legacy.results.length, 1);

  const emptyValid = parseScreenPayload({
    last_market_date: "2026-01-01",
    model: "consensus",
    summary: { ...validSummary, total_stocks: 0, bullish_count: 0 },
    results: [],
  });
  assert.equal(emptyValid.results.length, 0);
});

test("parseScreenPayload rejects corrupt stock rows without throwing silently", () => {
  assert.throws(
    () =>
      parseScreenPayload(
        {
          last_market_date: "2026-12-18",
          model: "broken",
          summary: validSummary,
          results: [{ symbol: "INFY", last_close: "bad" }],
        },
        "broken-model"
      ),
    SchemaValidationError
  );
});

test("parseCandlestickBundle validates structure and rejects bad entries", () => {
  const ok = parseCandlestickBundle({
    last_market_date: "2026-12-18",
    summary: {
      total_stocks: 1,
      with_patterns: 0,
      bullish_patterns: 0,
      bearish_patterns: 0,
      pattern_counts: {},
    },
    stocks: {
      INFY: {
        symbol: "INFY",
        name: "Infosys",
        last_market_date: "2026-12-18",
        last_close: 1500,
        dominant_bias: "neutral",
        patterns: [],
        technicals: {
          trend_10d: "up",
          rsi14: 55,
          ema20_gap_pct: 1.2,
          ema50_gap_pct: 2.1,
          ema20_above_50: true,
          atr14_pct: 1.8,
          vol_ratio20: 1.1,
          ret_5d_pct: 1.5,
          ret_20d_pct: 3.0,
          turnover_20d_cr: 420.5,
        },
        recent_candles: [],
      },
    },
    errors: [],
  });
  assert.equal(ok.stocks.INFY.technicals.turnover_20d_cr, 420.5);
  assert.throws(
    () => parseCandlestickBundle({ last_market_date: "2026-12-18", stocks: { INFY: {} } }),
    SchemaValidationError
  );
});

test("parseScorecardBundle returns null when malformed", () => {
  assert.equal(parseScorecardBundle({ foo: "bar" }), null);
  const basic = parseScorecardBundle({ models: {}, pending_dates: [], settled_dates_count: 0 });
  assert.ok(basic);
  assert.equal(basic.confluence, null);

  const cohortRow = {
    n_dates_present: 19,
    n_obs: 800,
    avg_names_per_day: 42.1,
    mean_ret_pct: 0.95,
    excess_vs_univ_pct: 0.85,
    hit_rate_pct: 56.0,
  };
  const winBlock = {
    n_dates: 19,
    aligned_spread_pct: 1.16,
    aligned_excess_spread_pct: 1.17,
    cohorts: {
      "ALIGNED BULLISH": cohortRow,
      "SINGLE / UNCONFIRMED": { ...cohortRow, mean_ret_pct: 0.46, excess_vs_univ_pct: 0.34 },
      "SIGNAL CONFLICT": { ...cohortRow, mean_ret_pct: -0.08, excess_vs_univ_pct: -0.19 },
      "ALIGNED BEARISH": { ...cohortRow, mean_ret_pct: -0.21, excess_vs_univ_pct: -0.32 },
    },
  };
  const validConf = parseScorecardBundle({
    models: {},
    pending_dates: [],
    settled_dates_count: 19,
    confluence: {
      horizon: 5,
      settled_dates: ["2026-12-11"],
      ...winBlock,
      windows: { "30d": winBlock, "90d": winBlock, all: winBlock },
    },
  });
  assert.ok(validConf?.confluence);
  assert.equal(validConf.confluence.aligned_spread_pct, 1.16);
  assert.equal(validConf.confluence.cohorts["ALIGNED BULLISH"].avg_names_per_day, 42.1);

  const malformedConf = parseScorecardBundle({
    models: {},
    pending_dates: [],
    settled_dates_count: 19,
    confluence: {
      horizon: 5,
      settled_dates: ["2026-12-11"],
      n_dates: 19,
      cohorts: { "ALIGNED BULLISH": cohortRow }, // missing other 3 required cohorts
    },
  });
  assert.ok(malformedConf);
  assert.equal(malformedConf.confluence, null);
});

test("parseStockHistoryBundle validates per-stock history map", () => {
  assert.equal(parseStockHistoryBundle({ dates: [] }), null);
  assert.ok(
    parseStockHistoryBundle({
      schema_version: 1,
      dates: ["2026-12-11"],
      stocks: { RELIANCE: { rows: [] } },
    })
  );
});

test("parseXiezhiSnapshotBundle extracts -20..+20 trend confidence and skips bad rows", () => {
  assert.equal(parseXiezhiSnapshotBundle({}), null);
  const parsed = parseXiezhiSnapshotBundle({
    last_market_date: "2026-12-21",
    regime: {
      status: "CASH_SHIELD",
      strict_throttle: 0.0,
      index_above_ema100: false,
      breadth_above_ema50_pct: 31.7,
    },
    universe_snapshot: {
      lauruslabs: { confidence: 20.0, ann_vol_pct: 40.9, stop_pct: 12.89 },
      badrow: { confidence: "NaN" },
    },
  });
  assert.ok(parsed);
  assert.equal(parsed.regime?.status, "CASH_SHIELD");
  assert.equal(parsed.stocks.LAURUSLABS?.confidence, 20.0);
  assert.equal(parsed.stocks.BADROW, undefined);
});

test("tradingViewChartUrl formats NSE symbols cleanly", () => {
  assert.equal(
    tradingViewChartUrl("RELIANCE"),
    "https://www.tradingview.com/chart/?symbol=NSE%3ARELIANCE"
  );
  assert.equal(
    tradingViewChartUrl("BAJAJ-AUTO"),
    "https://www.tradingview.com/chart/?symbol=NSE%3ABAJAJ_AUTO"
  );
  assert.equal(
    tradingViewChartUrl("m&m"),
    "https://www.tradingview.com/chart/?symbol=NSE%3AM%26M"
  );
});
