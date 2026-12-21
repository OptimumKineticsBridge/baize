import { formatShortDate } from "../api";
import type { ModelType, StockPrediction } from "../types";

interface ForecastChartProps {
  stock: StockPrediction;
  modelType: ModelType;
}

export function ForecastChart({ stock, modelType }: ForecastChartProps) {
  const width = 380;
  const height = 216;
  const padLeft = 58;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 34;

  const allValues = [
    stock.last_close,
    ...stock.forecast.flatMap((d) => [
      d.high,
      d.low,
      d.open ?? d.close,
      d.close,
    ]),
  ];
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const margin = (rawMax - rawMin || rawMax * 0.02 || 1) * 0.14;
  const minVal = rawMin - margin;
  const maxVal = rawMax + margin;
  const span = maxVal - minVal || 1;

  const totalCols = stock.forecast.length + 1;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const colW = plotW / totalCols;

  const toX = (idx: number) => padLeft + colW * idx + colW / 2;
  const toY = (v: number) => padTop + ((maxVal - v) / span) * plotH;

  const yTicks = [0, 0.33, 0.67, 1].map((t) => maxVal - t * span);
  const baseLineY = toY(stock.last_close);

  const pathCoords = [
    [toX(0), toY(stock.last_close)],
    ...stock.forecast.map((d, i) => [toX(i + 1), toY(d.close)]),
  ];
  const closePath = pathCoords
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");

  const isBandMode = modelType === "quantile" || modelType === "consensus";
  const accentColor = stock.pred_return_pct >= 0 ? "var(--bull)" : "var(--bear)";

  // Build shaded uncertainty fan polygon for quantile / consensus models
  const bandPoints = isBandMode
    ? [
        `${toX(0).toFixed(1)},${toY(stock.last_close).toFixed(1)}`,
        ...stock.forecast.map((d, i) => `${toX(i + 1).toFixed(1)},${toY(d.high).toFixed(1)}`),
        ...[...stock.forecast]
          .reverse()
          .map(
            (d, revI) =>
              `${toX(stock.forecast.length - revI).toFixed(1)},${toY(d.low).toFixed(1)}`
          ),
      ].join(" ")
    : "";

  return (
    <svg
      className="forecast-chart"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Five-day forecast chart for ${stock.symbol}`}
    >
      {/* Horizontal engraved hairlines */}
      {yTicks.map((tick, i) => {
        const y = toY(tick);
        return (
          <g key={i}>
            <line
              x1={padLeft}
              y1={y}
              x2={width - padRight}
              y2={y}
              stroke="var(--rule)"
              strokeWidth="1"
            />
            <text
              x={padLeft - 9}
              y={y + 3.5}
              textAnchor="end"
              className="chart-axis-text"
            >
              {tick >= 1000 ? tick.toFixed(0) : tick.toFixed(1)}
            </text>
          </g>
        );
      })}

      {/* Baseline anchor at last actual close */}
      <line
        x1={padLeft}
        y1={baseLineY}
        x2={width - padRight}
        y2={baseLineY}
        stroke="var(--ink-soft)"
        strokeWidth="1"
        strokeDasharray="3 3"
        opacity="0.65"
      />

      {isBandMode ? (
        <>
          <polygon
            points={bandPoints}
            fill={accentColor}
            fillOpacity="0.14"
            stroke="none"
          />
          <path
            d={closePath}
            fill="none"
            stroke={accentColor}
            strokeWidth="2"
            strokeLinecap="square"
            strokeLinejoin="miter"
          />
          {stock.forecast.map((day, idx) => {
            const cx = toX(idx + 1);
            return (
              <g key={day.date}>
                <line
                  x1={cx}
                  y1={toY(day.high)}
                  x2={cx}
                  y2={toY(day.low)}
                  stroke={accentColor}
                  strokeWidth="1"
                  opacity="0.5"
                />
                <circle cx={cx} cy={toY(day.close)} r="3" fill={accentColor} />
                <text
                  x={cx}
                  y={height - 11}
                  textAnchor="middle"
                  className="chart-axis-text"
                >
                  {formatShortDate(day.date).toUpperCase()}
                </text>
              </g>
            );
          })}
        </>
      ) : (
        <>
          <path
            d={closePath}
            fill="none"
            stroke="var(--ink-muted)"
            strokeWidth="1"
            strokeDasharray="2 3"
          />
          {stock.forecast.map((day, idx) => {
            const cx = toX(idx + 1);
            const openVal = day.open ?? day.close;
            const isUp = day.close >= openVal;
            const strokeColor = isUp ? "var(--bull)" : "var(--bear)";
            const highY = toY(day.high);
            const lowY = toY(day.low);
            const openY = toY(openVal);
            const closeY = toY(day.close);
            const bodyTop = Math.min(openY, closeY);
            const bodyH = Math.max(Math.abs(closeY - openY), 2.5);
            const bodyW = Math.min(18, colW * 0.44);

            return (
              <g key={day.date}>
                <line
                  x1={cx}
                  y1={highY}
                  x2={cx}
                  y2={lowY}
                  stroke={strokeColor}
                  strokeWidth="1.25"
                />
                <rect
                  x={cx - bodyW / 2}
                  y={bodyTop}
                  width={bodyW}
                  height={bodyH}
                  fill={isUp ? "var(--paper-bright)" : "var(--bear)"}
                  stroke={strokeColor}
                  strokeWidth="1.4"
                />
                <text
                  x={cx}
                  y={height - 11}
                  textAnchor="middle"
                  className="chart-axis-text"
                >
                  {formatShortDate(day.date).toUpperCase()}
                </text>
              </g>
            );
          })}
        </>
      )}

      {/* Diamond anchor mark for last actual close */}
      <rect
        x={toX(0) - 4}
        y={toY(stock.last_close) - 4}
        width="8"
        height="8"
        fill="var(--ink)"
        transform={`rotate(45 ${toX(0)} ${toY(stock.last_close)})`}
      />
      <text
        x={toX(0)}
        y={height - 11}
        textAnchor="middle"
        className="chart-axis-text chart-anchor-label"
      >
        LAST
      </text>
    </svg>
  );
}
