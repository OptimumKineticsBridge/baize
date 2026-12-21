import { formatShortDate } from "../api";
import type { ModelType, StockPrediction } from "../types";
import type { ActualCandle } from "./types";

interface CombinedChartProps {
  stock: StockPrediction;
  actualCandles: ActualCandle[];
  modelType: ModelType;
}

/**
 * Continuous Japanese print chart:
 *   [Last 12 actual daily OHLC candles]  |  [5-day AI forecast (candles or p10-p90 fan)]
 */
export function CombinedChart({
  stock,
  actualCandles,
  modelType,
}: CombinedChartProps) {
  const actual = actualCandles.slice(-12);
  const forecast = stock.forecast;
  const totalCols = actual.length + forecast.length;

  const width = 420;
  const height = 228;
  const padLeft = 52;
  const padRight = 10;
  const padTop = 22;
  const padBottom = 32;

  const allValues = [
    stock.last_close,
    ...actual.flatMap((c) => [c.high, c.low]),
    ...forecast.flatMap((d) => [d.high, d.low, d.open ?? d.close, d.close]),
  ];
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const margin = (rawMax - rawMin || rawMax * 0.02 || 1) * 0.12;
  const minVal = rawMin - margin;
  const maxVal = rawMax + margin;
  const span = maxVal - minVal || 1;

  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const colW = plotW / Math.max(totalCols, 1);
  const bodyW = Math.min(11, colW * 0.56);

  const toX = (i: number) => padLeft + colW * i + colW / 2;
  const toY = (v: number) => padTop + ((maxVal - v) / span) * plotH;

  const yTicks = [0, 0.33, 0.67, 1].map((t) => maxVal - t * span);
  const dividerX = padLeft + colW * actual.length;
  const baseLineY = toY(stock.last_close);

  const isBandMode = modelType === "quantile" || modelType === "consensus";
  const accentColor = stock.pred_return_pct >= 0 ? "var(--bull)" : "var(--bear)";

  const anchorX = actual.length > 0 ? toX(actual.length - 1) : dividerX;
  const forecastPath = [
    `${anchorX.toFixed(1)},${toY(stock.last_close).toFixed(1)}`,
    ...forecast.map(
      (d, i) => `${toX(actual.length + i).toFixed(1)},${toY(d.close).toFixed(1)}`
    ),
  ].join(" ");

  const bandPoints = isBandMode
    ? [
        `${anchorX.toFixed(1)},${toY(stock.last_close).toFixed(1)}`,
        ...forecast.map(
          (d, i) => `${toX(actual.length + i).toFixed(1)},${toY(d.high).toFixed(1)}`
        ),
        ...[...forecast]
          .reverse()
          .map(
            (d, revI) =>
              `${toX(actual.length + forecast.length - 1 - revI).toFixed(1)},${toY(d.low).toFixed(1)}`
          ),
      ].join(" ")
    : "";

  return (
    <svg
      className="forecast-chart"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Actual and projected candlestick chart for ${stock.symbol}`}
    >
      {/* Forecast zone subtle tint */}
      {actual.length > 0 && (
        <rect
          x={dividerX}
          y={padTop}
          width={width - padRight - dividerX}
          height={plotH}
          fill="var(--paper-tint)"
          opacity="0.7"
        />
      )}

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
              x={padLeft - 7}
              y={y + 3.5}
              textAnchor="end"
              className="chart-axis-text"
            >
              {tick >= 1000 ? tick.toFixed(0) : tick.toFixed(1)}
            </text>
          </g>
        );
      })}

      {/* Last close horizontal guide */}
      <line
        x1={padLeft}
        y1={baseLineY}
        x2={width - padRight}
        y2={baseLineY}
        stroke="var(--ink-muted)"
        strokeWidth="0.9"
        strokeDasharray="2 3"
        opacity="0.55"
      />

      {/* Zone labels */}
      {actual.length > 0 && (
        <text x={padLeft + 4} y={padTop - 7} className="chart-zone-label">
          ACTUAL ({actual.length}D)
        </text>
      )}
      <text
        x={width - padRight - 2}
        y={padTop - 7}
        textAnchor="end"
        className="chart-zone-label chart-zone-forecast"
      >
        FORECAST ({forecast.length}D)
      </text>

      {/* Vertical TODAY separator */}
      {actual.length > 0 && (
        <line
          x1={dividerX}
          y1={padTop}
          x2={dividerX}
          y2={height - padBottom}
          stroke="var(--seal)"
          strokeWidth="1.2"
          strokeDasharray="3 3"
        />
      )}

      {/* Actual Nison candlesticks (hollow ink/pine for rising, filled cinnabar for falling) */}
      {actual.map((c, idx) => {
        const cx = toX(idx);
        const isUp = c.close >= c.open;
        const stroke = isUp ? "var(--bull)" : "var(--bear)";
        const top = Math.min(toY(c.open), toY(c.close));
        const bh = Math.max(Math.abs(toY(c.close) - toY(c.open)), 2);
        const isLast = idx === actual.length - 1;

        return (
          <g key={c.date}>
            {isLast && (
              <rect
                x={cx - colW * 0.45}
                y={padTop}
                width={colW * 0.9}
                height={plotH}
                fill="var(--gold-wash)"
              />
            )}
            <line
              x1={cx}
              y1={toY(c.high)}
              x2={cx}
              y2={toY(c.low)}
              stroke={stroke}
              strokeWidth="1.15"
            />
            <rect
              x={cx - bodyW / 2}
              y={top}
              width={bodyW}
              height={bh}
              fill={isUp ? "var(--paper-bright)" : "var(--bear)"}
              stroke={stroke}
              strokeWidth="1.25"
            />
            {(idx === 0 || idx === actual.length - 1) && (
              <text
                x={cx}
                y={height - 12}
                textAnchor={idx === 0 ? "start" : "end"}
                className={`chart-axis-text ${isLast ? "chart-anchor-label" : ""}`}
              >
                {formatShortDate(c.date).toUpperCase()}
              </text>
            )}
          </g>
        );
      })}

      {/* Forecast projection */}
      {isBandMode ? (
        <>
          <polygon points={bandPoints} fill={accentColor} fillOpacity="0.18" />
          <polyline
            points={forecastPath}
            fill="none"
            stroke={accentColor}
            strokeWidth="2"
          />
          {forecast.map((d, i) => {
            const cx = toX(actual.length + i);
            return (
              <g key={d.date}>
                <line
                  x1={cx}
                  y1={toY(d.high)}
                  x2={cx}
                  y2={toY(d.low)}
                  stroke={accentColor}
                  strokeWidth="1"
                  opacity="0.5"
                />
                <circle cx={cx} cy={toY(d.close)} r="2.7" fill={accentColor} />
              </g>
            );
          })}
        </>
      ) : (
        <>
          <polyline
            points={forecastPath}
            fill="none"
            stroke="var(--ink-muted)"
            strokeWidth="0.9"
            strokeDasharray="2 3"
          />
          {forecast.map((d, i) => {
            const cx = toX(actual.length + i);
            const openV = d.open ?? d.close;
            const isUp = d.close >= openV;
            const stroke = isUp ? "var(--bull)" : "var(--bear)";
            const top = Math.min(toY(openV), toY(d.close));
            const bh = Math.max(Math.abs(toY(d.close) - toY(openV)), 2);
            return (
              <g key={d.date}>
                <line
                  x1={cx}
                  y1={toY(d.high)}
                  x2={cx}
                  y2={toY(d.low)}
                  stroke={stroke}
                  strokeWidth="1.15"
                  strokeDasharray="2 1"
                />
                <rect
                  x={cx - bodyW / 2}
                  y={top}
                  width={bodyW}
                  height={bh}
                  fill={isUp ? "var(--paper-bright)" : "var(--bear)"}
                  fillOpacity={0.9}
                  stroke={stroke}
                  strokeWidth="1.25"
                />
              </g>
            );
          })}
        </>
      )}

      {forecast.length > 0 && (
        <text
          x={toX(actual.length + forecast.length - 1)}
          y={height - 12}
          textAnchor="end"
          className="chart-axis-text"
        >
          {formatShortDate(forecast[forecast.length - 1].date).toUpperCase()}
        </text>
      )}
    </svg>
  );
}
