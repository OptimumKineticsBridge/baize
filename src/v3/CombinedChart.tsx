import { TradingViewCandleChart } from "../components/TradingViewCandleChart";
import type { ModelType, StockPrediction } from "../types";
import type { ActualCandle, NisonPattern } from "./types";

interface CombinedChartProps {
  stock: StockPrediction;
  actualCandles: ActualCandle[];
  modelType: ModelType;
  showMarkers?: boolean;
  primaryPattern?: NisonPattern | null;
}

export function CombinedChart({
  stock,
  actualCandles,
  modelType,
  showMarkers = true,
  primaryPattern = null,
}: CombinedChartProps) {
  return (
    <TradingViewCandleChart
      stock={stock}
      actualCandles={actualCandles}
      modelType={modelType}
      showMarkers={showMarkers}
      primaryPattern={primaryPattern}
      height={310}
    />
  );
}
