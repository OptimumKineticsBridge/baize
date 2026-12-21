import type { StockPrediction } from "../types";

interface SparklineProps {
  stock: StockPrediction;
}

export function Sparkline({ stock }: SparklineProps) {
  const points = [stock.last_close, ...stock.forecast.map((d) => d.close)];
  const width = 84;
  const height = 28;
  const padX = 4;
  const padY = 4;

  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = max - min || Math.max(stock.last_close * 0.01, 1);

  const toX = (i: number) =>
    padX + (i / Math.max(points.length - 1, 1)) * (width - padX * 2);
  const toY = (v: number) =>
    height - padY - ((v - min) / span) * (height - padY * 2);

  const linePath = points
    .map((v, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`)
    .join(" ");

  const baseY = toY(stock.last_close);
  const isBull = stock.pred_return_pct >= 0;
  const stroke = isBull ? "var(--bull)" : "var(--bear)";
  const endX = toX(points.length - 1);
  const endY = toY(points[points.length - 1]);

  return (
    <svg
      className="sparkline"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      aria-hidden="true"
    >
      <line
        x1={padX}
        y1={baseY}
        x2={width - padX}
        y2={baseY}
        stroke="var(--rule-strong)"
        strokeWidth="1"
        strokeDasharray="1.5 2.5"
      />
      <path
        d={linePath}
        fill="none"
        stroke={stroke}
        strokeWidth="1.5"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <circle
        cx={toX(0)}
        cy={baseY}
        r="2"
        fill="var(--paper)"
        stroke="var(--ink-soft)"
        strokeWidth="1.2"
      />
      <circle cx={endX} cy={endY} r="2.2" fill={stroke} />
    </svg>
  );
}
