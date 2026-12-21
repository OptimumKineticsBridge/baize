import { formatShortDate } from "../api";
import type { StockPrediction } from "../types";

interface ForecastChartProps {
  stock: StockPrediction;
}

export function ForecastChart({ stock }: ForecastChartProps) {
  const width = 360;
  const height = 210;
  const padLeft = 56;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 34;

  const allValues = [
    stock.last_close,
    ...stock.forecast.flatMap((d) => [d.high, d.low, d.open, d.close]),
  ];
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const margin = (rawMax - rawMin || rawMax * 0.02 || 1) * 0.12;
  const minVal = rawMin - margin;
  const maxVal = rawMax + margin;
  const span = maxVal - minVal || 1;

  const totalCols = stock.forecast.length + 1;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const colW = plotW / totalCols;

  const toX = (idx: number) => padLeft + colW * idx + colW / 2;
  const toY = (v: number) => padTop + ((maxVal - v) / span) * plotH;

  const yTicks = [0, 0.5, 1].map((t) => maxVal - t * span);
  const baseLineY = toY(stock.last_close);

  const pathCoords = [
    [toX(0), toY(stock.last_close)],
    ...stock.forecast.map((d, i) => [toX(i + 1), toY(d.close)]),
  ];
  const closePath = pathCoords
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");

  const overallBull = stock.pred_return_pct >= 0;

  return (
    <svg
      className="forecast-chart"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`5-day OHLC forecast chart for ${stock.symbol}`}
    >
      {/* Grid lines + Y labels */}
      {yTicks.map((tick, i) => {
        const y = toY(tick);
        return (
          <g key={i}>
            <line
              x1={padLeft}
              y1={y}
              x2={width - padRight}
              y2={y}
              stroke="var(--border)"
              strokeWidth="1"
            />
            <text
              x={padLeft - 8}
              y={y + 4}
              textAnchor="end"
              className="chart-axis-text"
            >
              {tick >= 1000 ? tick.toFixed(0) : tick.toFixed(1)}
            </text>
          </g>
        );
      })}

      {/* Last close reference line */}
      <line
        x1={padLeft}
        y1={baseLineY}
        x2={width - padRight}
        y2={baseLineY}
        stroke="var(--muted)"
        strokeWidth="1"
        strokeDasharray="4 4"
        opacity="0.6"
      />

      {/* Trend connector across predicted closes */}
      <path
        d={closePath}
        fill="none"
        stroke={overallBull ? "var(--bull)" : "var(--bear)"}
        strokeWidth="1.5"
        strokeDasharray="3 3"
        opacity="0.7"
      />

      {/* Anchor candle/dot for last actual close */}
      <circle
        cx={toX(0)}
        cy={toY(stock.last_close)}
        r="5"
        fill="var(--text)"
        stroke="var(--bg-elevated)"
        strokeWidth="2"
      />
      <text
        x={toX(0)}
        y={height - 12}
        textAnchor="middle"
        className="chart-axis-text chart-anchor-label"
      >
        Last
      </text>

      {/* Predicted OHLC candles */}
      {stock.forecast.map((day, idx) => {
        const cx = toX(idx + 1);
        const isUp = day.close >= day.open;
        const color = isUp ? "var(--bull)" : "var(--bear)";
        const highY = toY(day.high);
        const lowY = toY(day.low);
        const openY = toY(day.open);
        const closeY = toY(day.close);
        const bodyTop = Math.min(openY, closeY);
        const bodyH = Math.max(Math.abs(closeY - openY), 3);
        const bodyW = Math.min(18, colW * 0.44);

        return (
          <g key={day.date}>
            <line
              x1={cx}
              y1={highY}
              x2={cx}
              y2={lowY}
              stroke={color}
              strokeWidth="2"
              strokeLinecap="round"
            />
            <rect
              x={cx - bodyW / 2}
              y={bodyTop}
              width={bodyW}
              height={bodyH}
              rx="2.5"
              fill={color}
              fillOpacity={isUp ? 0.92 : 0.78}
            />
            <text
              x={cx}
              y={height - 12}
              textAnchor="middle"
              className="chart-axis-text"
            >
              {formatShortDate(day.date)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
