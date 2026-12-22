import type { ModelType, StockPrediction } from "../types";
import type { ActualCandle } from "../v3/types";
import { TradingViewCandleChart } from "./TradingViewCandleChart";

interface ForecastChartProps {
  stock: StockPrediction;
  modelType: ModelType;
  actualCandles?: ActualCandle[];
}

export function ForecastChart({
  stock,
  modelType,
  actualCandles = [],
}: ForecastChartProps) {
  return (
    <TradingViewCandleChart
      stock={stock}
      actualCandles={actualCandles}
      modelType={modelType}
      showMarkers={false}
      height={270}
    />
  );
}
