import type { StockPrediction } from "./types.ts";
import type { CandlestickEntry } from "./v3/types.ts";

export interface AtrRiskPlan {
  direction: "long" | "short";
  atrPct: number;
  atrPerShare: number;
  atrSource: "atr14" | "atr20" | "forecast-est";
  stopDistance: number;
  stopPrice: number;
  targetPrice: number;
  rewardDistance: number;
  riskRewardRatio: number;
  riskBudgetInr: number;
  suggestedQty: number;
  positionValueInr: number;
  positionPctOfCap: number;
}

export function computeAtrRiskPlan(
  stock: StockPrediction,
  candleInfo: CandlestickEntry | null,
  capitalInr: number,
  riskPct: number,
  atrMult: number
): AtrRiskPlan | null {
  const entry = stock.last_close;
  if (!(entry > 0) || !(capitalInr > 0) || !(riskPct > 0) || !(atrMult > 0)) {
    return null;
  }

  let atrPct: number | null = null;
  let atrSource: AtrRiskPlan["atrSource"] = "atr14";
  const t = candleInfo?.technicals;
  if (t && typeof t.atr14_pct === "number" && t.atr14_pct > 0) {
    atrPct = t.atr14_pct;
    atrSource = "atr14";
  } else if (t && typeof t.atr20_pct === "number" && t.atr20_pct > 0) {
    atrPct = t.atr20_pct;
    atrSource = "atr20";
  } else if (stock.forecast.length > 0) {
    const dayRanges = stock.forecast
      .map((d) => ((d.high - d.low) / Math.max(entry, 1)) * 100)
      .filter((x) => x > 0);
    if (dayRanges.length > 0) {
      atrPct = Math.max(
        0.5,
        dayRanges.reduce((a, b) => a + b, 0) / dayRanges.length
      );
      atrSource = "forecast-est";
    }
  }

  if (atrPct === null || !(atrPct > 0)) return null;

  const isBull = stock.pred_return_pct >= 0;
  const atrPerShare = entry * (atrPct / 100);
  const stopDistance = atrPerShare * atrMult;
  if (!(stopDistance > 0)) return null;

  const stopPrice = isBull
    ? Math.max(0.05, entry - stopDistance)
    : entry + stopDistance;
  const targetPrice = stock.pred_end_close;
  const rewardDistance = isBull
    ? Math.max(0, targetPrice - entry)
    : Math.max(0, entry - targetPrice);
  const riskRewardRatio = rewardDistance / stopDistance;

  const riskBudgetInr = capitalInr * (riskPct / 100);
  const suggestedQty = Math.max(0, Math.floor(riskBudgetInr / stopDistance));
  const positionValueInr = suggestedQty * entry;
  const positionPctOfCap = (positionValueInr / capitalInr) * 100;

  return {
    direction: isBull ? "long" : "short",
    atrPct,
    atrPerShare,
    atrSource,
    stopDistance,
    stopPrice,
    targetPrice,
    rewardDistance,
    riskRewardRatio,
    riskBudgetInr,
    suggestedQty,
    positionValueInr,
    positionPctOfCap,
  };
}
