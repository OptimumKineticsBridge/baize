import type { ActualCandle, NisonPattern, StockTechnicals } from "./types";

export interface PatternConfirmation {
  volumeStatus: "confirmed" | "normal" | "weak";
  volumeLabel: string;
  trendStatus: "aligned" | "neutral" | "counter";
  trendLabel: string;
  nextCloseRule: string;
  triggerPrice: number | null;
  invalidationPrice: number | null;
  conviction: 1 | 2 | 3;
  convictionLabel: "HIGH" | "MEDIUM" | "LOW";
  priorDayCheck: string | null;
}

/**
 * Evaluates Steve Nison's 3-pillar confirmation checklist strictly from actual bars:
 *   1. Prior trend context
 *   2. Volume expansion (ratio vs 20d avg)
 *   3. Exact next-session confirmation & invalidation price levels
 */
export function evaluateConfirmation(
  pattern: NisonPattern,
  candles: ActualCandle[],
  tech: StockTechnicals
): PatternConfirmation {
  const vr = tech.vol_ratio20 ?? 1;
  const volumeStatus: PatternConfirmation["volumeStatus"] =
    vr >= 1.5 ? "confirmed" : vr >= 0.9 ? "normal" : "weak";
  const volumeLabel =
    volumeStatus === "confirmed"
      ? `Vol confirmed (${vr}× avg)`
      : volumeStatus === "normal"
        ? `Normal vol (${vr}× avg)`
        : `Low vol (${vr}× avg)`;

  let trendStatus: PatternConfirmation["trendStatus"] = "neutral";
  let trendLabel = `10D trend: ${tech.trend_10d}`;
  if (pattern.bias === "bullish") {
    if (tech.trend_10d === "down") {
      trendStatus = "aligned";
      trendLabel = "After downtrend ✓";
    } else if (tech.trend_10d === "up") {
      trendStatus = "neutral";
      trendLabel = "In uptrend (continuation)";
    }
  } else if (pattern.bias === "bearish") {
    if (tech.trend_10d === "up") {
      trendStatus = "aligned";
      trendLabel = "After uptrend ✓";
    } else if (tech.trend_10d === "down") {
      trendStatus = "neutral";
      trendLabel = "In downtrend (continuation)";
    }
  } else {
    trendLabel = `Indecision in ${tech.trend_10d} trend`;
  }

  // Latest bar trigger / invalidation prices
  let triggerPrice: number | null = null;
  let invalidationPrice: number | null = null;
  let nextCloseRule = "Wait for next session close to break today's range.";

  if (candles.length >= 1) {
    const last = candles[candles.length - 1];
    const window = candles.slice(-Math.min(pattern.candles, candles.length));
    const patHigh = Math.max(...window.map((c) => c.high));
    const patLow = Math.min(...window.map((c) => c.low));

    if (pattern.bias === "bullish") {
      triggerPrice = round2(last.high);
      invalidationPrice = round2(patLow);
      nextCloseRule = `Confirm on close above ₹${triggerPrice.toFixed(1)} · Invalidates below ₹${invalidationPrice.toFixed(1)}`;
    } else if (pattern.bias === "bearish") {
      triggerPrice = round2(last.low);
      invalidationPrice = round2(patHigh);
      nextCloseRule = `Confirm on close below ₹${triggerPrice.toFixed(1)} · Invalidates above ₹${invalidationPrice.toFixed(1)}`;
    } else {
      triggerPrice = round2(last.high);
      invalidationPrice = round2(last.low);
      nextCloseRule = `Breakout above ₹${triggerPrice.toFixed(1)} favors bulls · Below ₹${invalidationPrice.toFixed(1)} favors bears`;
    }
  }

  // Check if yesterday's candle showed an immediate reversal-confirmation follow-through today
  let priorDayCheck: string | null = null;
  if (candles.length >= 2) {
    const prev = candles[candles.length - 2];
    const last = candles[candles.length - 1];
    const prevRange = Math.max(prev.high - prev.low, 1e-9);
    const prevBody = Math.abs(prev.close - prev.open);
    const prevLowerWick = Math.min(prev.open, prev.close) - prev.low;
    const prevUpperWick = prev.high - Math.max(prev.open, prev.close);

    if (prevLowerWick >= 2 * prevBody && prevBody <= 0.35 * prevRange && last.close > prev.high) {
      priorDayCheck = `Yesterday's long lower-shadow bar was confirmed today (close > ₹${prev.high.toFixed(1)}).`;
    } else if (prevUpperWick >= 2 * prevBody && prevBody <= 0.35 * prevRange && last.close < prev.low) {
      priorDayCheck = `Yesterday's long upper-shadow rejection was confirmed today (close < ₹${prev.low.toFixed(1)}).`;
    }
  }

  // Transparent conviction rating (1–3)
  let score = 0;
  if (pattern.strength >= 2) score += 1;
  if (volumeStatus === "confirmed") score += 1;
  if (trendStatus === "aligned") score += 1;
  if (
    (pattern.bias === "bullish" && tech.rsi14 !== null && tech.rsi14 <= 38) ||
    (pattern.bias === "bearish" && tech.rsi14 !== null && tech.rsi14 >= 65)
  ) {
    score += 1;
  }
  const conviction: 1 | 2 | 3 = score >= 3 ? 3 : score >= 2 ? 2 : 1;
  const convictionLabel: PatternConfirmation["convictionLabel"] =
    conviction === 3 ? "HIGH" : conviction === 2 ? "MEDIUM" : "LOW";

  return {
    volumeStatus,
    volumeLabel,
    trendStatus,
    trendLabel,
    nextCloseRule,
    triggerPrice,
    invalidationPrice,
    conviction,
    convictionLabel,
    priorDayCheck,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
