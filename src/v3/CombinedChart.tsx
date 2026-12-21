import { formatShortDate } from "../api";
import type { ModelType, StockPrediction } from "../types";
import type { ActualCandle, NisonPattern } from "./types";

interface CombinedChartProps {
  stock: StockPrediction;
  actualCandles: ActualCandle[];
  modelType: ModelType;
  showMarkers?: boolean;
  primaryPattern?: NisonPattern | null;
}

/**
 * Continuous Japanese print chart:
 *   [Last 12 actual daily OHLC candles + volume bars + optional pattern bracket]
 *     | TODAY |
 *   [5-day AI forecast (OHLC candles or p10-p90 fan)]
 */
export function CombinedChart({
  stock,
  actualCandles,
  modelType,
  showMarkers = true,
  primaryPattern = null,
}: CombinedChartProps) {
  const actual = actualCandles.slice(-12);
  const forecast = stock.forecast;
  const totalCols = actual.length + forecast.length;

  const width = 420;
  const height = 262;
  const padLeft = 52;
  const padRight = 10;
  const padTop = 34;
  const volHeight = 32;
  const gapAboveVol = 8;
  const padBottom = 26 + volHeight + gapAboveVol;

  const allValues = [
    stock.last_close,
    ...actual.flatMap((c) => [c.high, c.low]),
    ...forecast.flatMap((d) => [d.high, d.low, d.open ?? d.close, d.close]),
  ];
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const margin = (rawMax - rawMin || rawMax * 0.02 || 1) * 0.14;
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

  // Volume bars along the bottom (actual zone only)
  const volTop = padTop + plotH + gapAboveVol;
  const volBottom = volTop + volHeight;
  const vols = actual.map((c) => c.volume || 0);
  const maxVol = Math.max(...vols, 1);
  const avgVol = vols.length ? vols.reduce((a, b) => a + b, 0) / vols.length : 1;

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

  // Pattern bracket computation (highlights selected pattern's constituent bars)
  const markCount =
    showMarkers && primaryPattern && actual.length > 0
      ? Math.min(primaryPattern.candles, actual.length)
      : 0;
  const patStartIdx = actual.length - markCount;
  const patEndIdx = actual.length - 1;
  const patColor =
    primaryPattern?.bias === "bullish"
      ? "var(--bull)"
      : primaryPattern?.bias === "bearish"
        ? "var(--bear)"
        : "var(--gold)";
  const patSlice = markCount > 0 ? actual.slice(patStartIdx, patEndIdx + 1) : [];
  const patTopPrice = patSlice.length ? Math.max(...patSlice.map((c) => c.high)) : 0;
  const bracketY = Math.max(padTop + 14, toY(patTopPrice) - 10);
  const bracketLeft = markCount > 0 ? toX(patStartIdx) - bodyW * 0.6 : 0;
  const bracketRight = markCount > 0 ? toX(patEndIdx) + bodyW * 0.6 : 0;
  const bracketMid = (bracketLeft + bracketRight) / 2;
  const patSpanText =
    patSlice.length > 1
      ? `${patSlice.length}D · ${formatShortDate(patSlice[0].date)}–${formatShortDate(patSlice[patSlice.length - 1].date)}`
      : patSlice.length === 1
        ? `1D · ${formatShortDate(patSlice[0].date)}`
        : "";

  return (
    <svg
      className="forecast-chart"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={`Actual and projected candlestick chart with volume for ${stock.symbol}`}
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
        <text x={padLeft + 4} y={12} className="chart-zone-label">
          ACTUAL ({actual.length}D)
        </text>
      )}
      <text
        x={width - padRight - 2}
        y={12}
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
          y2={volBottom}
          stroke="var(--seal)"
          strokeWidth="1.2"
          strokeDasharray="3 3"
        />
      )}

      {/* Actual Nison candlesticks */}
      {actual.map((c, idx) => {
        const cx = toX(idx);
        const isUp = c.close >= c.open;
        const stroke = isUp ? "var(--bull)" : "var(--bear)";
        const top = Math.min(toY(c.open), toY(c.close));
        const bh = Math.max(Math.abs(toY(c.close) - toY(c.open)), 2);
        const inPattern = markCount > 0 && idx >= patStartIdx;
        const dimOther = markCount > 0 && !inPattern ? 0.52 : 1;

        return (
          <g key={c.date} opacity={dimOther}>
            {inPattern && (
              <rect
                x={cx - colW * 0.46}
                y={padTop}
                width={colW * 0.92}
                height={plotH}
                fill={
                  primaryPattern?.bias === "bullish"
                    ? "var(--bull-wash)"
                    : primaryPattern?.bias === "bearish"
                      ? "var(--bear-wash)"
                      : "var(--gold-wash)"
                }
              />
            )}
            <line
              x1={cx}
              y1={toY(c.high)}
              x2={cx}
              y2={toY(c.low)}
              stroke={stroke}
              strokeWidth={inPattern ? "1.6" : "1.15"}
            />
            <rect
              x={cx - bodyW / 2}
              y={top}
              width={bodyW}
              height={bh}
              fill={isUp ? "var(--paper-bright)" : "var(--bear)"}
              stroke={stroke}
              strokeWidth={inPattern ? "1.8" : "1.25"}
            />
          </g>
        );
      })}

      {/* Annotated pattern bracket (only when Markers ON) */}
      {markCount > 0 && primaryPattern && (
        <g aria-label={`Marked pattern: ${primaryPattern.name}`}>
          <path
            d={
              markCount === 1
                ? `M${bracketLeft},${bracketY + 4} L${bracketLeft},${bracketY} L${bracketRight},${bracketY} L${bracketRight},${bracketY + 4}`
                : `M${bracketLeft},${bracketY + 5} L${bracketLeft},${bracketY} L${bracketRight},${bracketY} L${bracketRight},${bracketY + 5}`
            }
            fill="none"
            stroke={patColor}
            strokeWidth="1.5"
          />
          {markCount === 1 && (
            <line
              x1={bracketMid}
              y1={bracketY - 2}
              x2={bracketMid}
              y2={bracketY + 3}
              stroke={patColor}
              strokeWidth="1.5"
            />
          )}
          <text
            x={Math.min(width - padRight - 4, bracketRight)}
            y={bracketY - 5}
            textAnchor="end"
            className="chart-pattern-label"
            fill={patColor}
          >
            {primaryPattern.kanji} {primaryPattern.name} ({patSpanText})
          </text>
        </g>
      )}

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

      {/* Volume Histogram (actual candles) */}
      <line
        x1={padLeft}
        y1={volTop}
        x2={width - padRight}
        y2={volTop}
        stroke="var(--rule)"
        strokeWidth="0.8"
      />
      <text x={padLeft - 7} y={volTop + 12} textAnchor="end" className="chart-axis-text">
        VOL
      </text>
      {actual.map((c, idx) => {
        const cx = toX(idx);
        const ratio = (c.volume || 0) / maxVol;
        const h = Math.max(ratio * (volHeight - 2), 1.5);
        const isHighVol = (c.volume || 0) >= 1.5 * avgVol;
        const isUp = c.close >= c.open;
        const fill = isHighVol
          ? isUp
            ? "var(--bull)"
            : "var(--bear)"
          : "var(--rule-strong)";
        return (
          <rect
            key={`v-${c.date}`}
            x={cx - bodyW / 2}
            y={volBottom - h}
            width={bodyW}
            height={h}
            fill={fill}
            opacity={isHighVol ? 0.9 : 0.6}
          />
        );
      })}

      {/* Date ticks */}
      {actual.length > 0 && (
        <>
          <text x={toX(0)} y={height - 8} textAnchor="start" className="chart-axis-text">
            {formatShortDate(actual[0].date).toUpperCase()}
          </text>
          <text
            x={toX(actual.length - 1)}
            y={height - 8}
            textAnchor="end"
            className="chart-axis-text chart-anchor-label"
          >
            {formatShortDate(actual[actual.length - 1].date).toUpperCase()}
          </text>
        </>
      )}
      {forecast.length > 0 && (
        <text
          x={toX(actual.length + forecast.length - 1)}
          y={height - 8}
          textAnchor="end"
          className="chart-axis-text"
        >
          {formatShortDate(forecast[forecast.length - 1].date).toUpperCase()}
        </text>
      )}
    </svg>
  );
}
