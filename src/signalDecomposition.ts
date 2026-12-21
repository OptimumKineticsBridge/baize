import type { ConsensusCalibration, StockPrediction } from "./types.ts";
import type { CandlestickEntry } from "./v3/types.ts";

export type SignalDirection = "bullish" | "bearish" | "neutral" | "missing";

export type AlignmentStatus = "aligned" | "conflict" | "mixed";

export type PillarId = "forecast" | "trend" | "volume" | "pattern";

export interface SignalPillar {
  id: PillarId;
  label: string;
  direction: SignalDirection;
  headline: string;
  detail: string;
}

export interface SignalDecomposition {
  status: AlignmentStatus;
  statusLabel: string;
  bullCount: number;
  bearCount: number;
  neutralCount: number;
  pillars: SignalPillar[];
  conflicts: string[];
  modelNote: string | null;
}

/**
 * Pattern IDs audited with negative or noisy standalone 10Y IC on Nifty 500
 * unless backed by volume/trend confirmation (Phase 4 empirical CDL audit).
 */
const LOW_EDGE_PATTERNS = new Set([
  "cdldoji",
  "cdllongleggeddoji",
  "cdlrickshawman",
  "cdlspinningtop",
  "cdl3inside",
  "cdlsticksandwich",
  "cdlinvertedhammer",
]);

function fmtSignedPct(val: number): string {
  const s = val > 0 ? "+" : "";
  return `${s}${val.toFixed(2)}%`;
}

export function decomposeSignals(params: {
  stock: StockPrediction;
  rank: number | null;
  totalStocks: number | null;
  candleInfo: CandlestickEntry | null;
  calibration?: ConsensusCalibration | null;
}): SignalDecomposition {
  const { stock, rank, totalStocks, candleInfo, calibration = null } = params;

  // 1. Model Forecast Rank
  const ret = stock.pred_return_pct;
  const forecastDir: SignalDirection =
    ret > 0.1 ? "bullish" : ret < -0.1 ? "bearish" : "neutral";
  let rankText = fmtSignedPct(ret);
  if (rank !== null && totalStocks !== null && totalStocks > 0) {
    const pctRank = Math.max(1, Math.round((rank / totalStocks) * 100));
    rankText = `${fmtSignedPct(ret)} · #${rank}/${totalStocks} (Top ${pctRank}%)`;
  }

  let forecastDetail = "Cross-sectional model rank";
  if (stock.model_count && stock.agreement_count) {
    forecastDetail =
      stock.agreement_dir === "split"
        ? `Cohort split (${stock.agreement_count}/${stock.model_count} lean)`
        : `${stock.agreement_count}/${stock.model_count} calibrated models agree`;
  }

  const forecastPillar: SignalPillar = {
    id: "forecast",
    label: "Model Forecast",
    direction: forecastDir,
    headline: rankText,
    detail: forecastDetail,
  };

  // 2. Trend Alignment (10D structure + EMA20/EMA50)
  const tech = candleInfo?.technicals ?? null;
  let trendPillar: SignalPillar;
  if (!tech) {
    trendPillar = {
      id: "trend",
      label: "Trend Alignment",
      direction: "missing",
      headline: "Unavailable",
      detail: "Candlestick technicals not loaded",
    };
  } else {
    const up10 = tech.trend_10d === "up";
    const down10 = tech.trend_10d === "down";
    const emaBull = tech.ema20_above_50 && tech.ema20_gap_pct >= 0;
    const emaBear = !tech.ema20_above_50 && tech.ema20_gap_pct <= 0;

    let dir: SignalDirection = "neutral";
    let headline = "Sideways / Mixed";
    if (up10 && (tech.ema20_above_50 || tech.ema20_gap_pct > 0)) {
      dir = "bullish";
      headline = emaBull ? "Uptrend · Above EMA20/50" : "10D Up";
    } else if (down10 && (!tech.ema20_above_50 || tech.ema20_gap_pct < 0)) {
      dir = "bearish";
      headline = emaBear ? "Downtrend · Below EMA20/50" : "10D Down";
    } else if (up10 || down10) {
      headline = `${tech.trend_10d.toUpperCase()} vs EMA20 ${tech.ema20_gap_pct >= 0 ? "+" : ""}${tech.ema20_gap_pct.toFixed(1)}%`;
    }
    const detail = `10D ${tech.trend_10d.toUpperCase()} · EMA20 ${tech.ema20_gap_pct >= 0 ? "+" : ""}${tech.ema20_gap_pct.toFixed(1)}% · EMA50 ${tech.ema50_gap_pct >= 0 ? "+" : ""}${tech.ema50_gap_pct.toFixed(1)}%`;
    trendPillar = {
      id: "trend",
      label: "Trend Alignment",
      direction: dir,
      headline,
      detail,
    };
  }

  // 3. Volume Ratio (directional expansion threshold >= 1.5x 20D avg from Phase 4 audit)
  let volumePillar: SignalPillar;
  if (!tech) {
    volumePillar = {
      id: "volume",
      label: "Volume Ratio",
      direction: "missing",
      headline: "Unavailable",
      detail: "20D volume baseline not loaded",
    };
  } else {
    const vr = tech.vol_ratio20 ?? 1;
    const barMove =
      typeof tech.ret_1d_pct === "number" ? tech.ret_1d_pct : tech.ret_5d_pct;
    let dir: SignalDirection = "neutral";
    let headline = `${vr.toFixed(2)}× 20D avg`;
    let detail = "Normal turnover (< 1.5× expansion threshold)";

    if (vr >= 1.5) {
      if (barMove > 0.3) {
        dir = "bullish";
        headline = `${vr.toFixed(2)}× Buying thrust`;
        detail = `Heavy volume on ${fmtSignedPct(barMove)} move`;
      } else if (barMove < -0.3) {
        dir = "bearish";
        headline = `${vr.toFixed(2)}× Selling pressure`;
        detail = `Heavy volume on ${fmtSignedPct(barMove)} decline`;
      } else {
        headline = `${vr.toFixed(2)}× Elevated churn`;
        detail = "High turnover with flat price net change";
      }
    } else if (vr < 0.8) {
      detail = "Light participation — breakouts lack conviction";
    }

    volumePillar = {
      id: "volume",
      label: "Volume Ratio",
      direction: dir,
      headline,
      detail,
    };
  }

  // 4. Validated Candlestick Pattern
  let patternPillar: SignalPillar;
  if (!candleInfo) {
    patternPillar = {
      id: "pattern",
      label: "Validated Pattern",
      direction: "missing",
      headline: "Unavailable",
      detail: "No candle audit entry",
    };
  } else {
    const pats = candleInfo.patterns;
    const bullPats = pats.filter((p) => p.bias === "bullish");
    const bearPats = pats.filter((p) => p.bias === "bearish");
    const top = pats[0];

    if (!top) {
      patternPillar = {
        id: "pattern",
        label: "Validated Pattern",
        direction: "neutral",
        headline: "No active pattern",
        detail: "Price action without a classical candle trigger",
      };
    } else if (bullPats.length > 0 && bearPats.length > 0) {
      patternPillar = {
        id: "pattern",
        label: "Validated Pattern",
        direction: "neutral",
        headline: `Mixed (${bullPats[0].name} vs ${bearPats[0].name})`,
        detail: "Conflicting bullish and bearish patterns detected simultaneously",
      };
    } else if (top.bias === "neutral" || (LOW_EDGE_PATTERNS.has(top.id) && (tech?.vol_ratio20 ?? 1) < 1.5)) {
      patternPillar = {
        id: "pattern",
        label: "Validated Pattern",
        direction: "neutral",
        headline: `${top.kanji} ${top.name} (Low-edge)`,
        detail: LOW_EDGE_PATTERNS.has(top.id)
          ? "Indecision/low-IC pattern without ≥1.5× volume confirmation"
          : "Indecision candle — await directional close",
      };
    } else {
      const volTag = (tech?.vol_ratio20 ?? 1) >= 1.5 ? " · Vol-confirmed" : "";
      patternPillar = {
        id: "pattern",
        label: "Validated Pattern",
        direction: top.bias,
        headline: `${top.kanji} ${top.name}${volTag}`,
        detail: `Strength ${top.strength}/3 (${top.bias}) · ${top.note}`,
      };
    }
  }

  const pillars = [forecastPillar, trendPillar, volumePillar, patternPillar];
  const bullPillars = pillars.filter((p) => p.direction === "bullish");
  const bearPillars = pillars.filter((p) => p.direction === "bearish");
  const neutralCount = pillars.filter((p) => p.direction === "neutral").length;

  const conflicts: string[] = [];
  if (bullPillars.length > 0 && bearPillars.length > 0) {
    for (const b of bullPillars) {
      for (const s of bearPillars) {
        conflicts.push(`${b.label} (Bullish: ${b.headline}) opposes ${s.label} (Bearish: ${s.headline})`);
      }
    }
  }

  // Check model divergence across raw model calls (distinguishing active vs pruned models)
  let modelNote: string | null = null;
  if (stock.model_calls && Object.keys(stock.model_calls).length > 1) {
    const prunedSet = new Set(calibration?.pruned_models.map((p) => p.id) ?? []);
    const activeEntries = Object.entries(stock.model_calls).filter(([id]) => !prunedSet.has(id));
    const prunedEntries = Object.entries(stock.model_calls).filter(([id]) => prunedSet.has(id));

    const activeBull = activeEntries.filter(([, v]) => v > 0.1).map(([k]) => k);
    const activeBear = activeEntries.filter(([, v]) => v < -0.1).map(([k]) => k);
    if (activeBull.length > 0 && activeBear.length > 0) {
      conflicts.push(
        `Calibrated models disagree: bullish (${activeBull.join(", ")}) vs bearish (${activeBear.join(", ")})`
      );
    }
    if (prunedEntries.length > 0) {
      modelNote = `Consensus excludes ${prunedEntries.map(([id]) => id).join(", ")} based on realized scorecard gating.`;
    }
  }

  let status: AlignmentStatus;
  let statusLabel: string;
  if (conflicts.length > 0) {
    status = "conflict";
    statusLabel = "SIGNAL CONFLICT";
  } else if (bullPillars.length >= 2 || bearPillars.length >= 2) {
    status = "aligned";
    statusLabel = bullPillars.length >= 2 ? "ALIGNED BULLISH" : "ALIGNED BEARISH";
  } else {
    status = "mixed";
    statusLabel = "SINGLE / UNCONFIRMED";
  }

  return {
    status,
    statusLabel,
    bullCount: bullPillars.length,
    bearCount: bearPillars.length,
    neutralCount,
    pillars,
    conflicts,
    modelNote,
  };
}
