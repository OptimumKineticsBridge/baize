import type { DataHealthWarning } from "../types";

interface FreshnessBannerProps {
  warnings: DataHealthWarning[];
}

export function FreshnessBanner({ warnings }: FreshnessBannerProps) {
  if (warnings.length === 0) return null;

  return (
    <div className="freshness-stack" role="status" aria-live="polite">
      {warnings.map((w) => (
        <div
          key={w.id}
          className={`notice-inline ${w.severity === "error" ? "notice-degraded" : ""}`}
        >
          <strong>{w.severity === "error" ? "Degraded Run · " : "Data Notice · "}</strong>
          {w.message}
        </div>
      ))}
    </div>
  );
}
