import { useMemo, useState } from "react";
import { formatINR } from "../api";
import { computeAtrRiskPlan } from "../riskMath";
import type { StockPrediction } from "../types";
import type { CandlestickEntry } from "../v3/types";

const CAPITAL_KEY = "baize:risk-capital:v1";
const RISK_PCT_KEY = "baize:risk-pct:v1";
const ATR_MULT_KEY = "baize:risk-atr-mult:v1";

function loadNumPref(key: string, fallback: number, min: number, max: number): number {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const n = Number(raw);
    return Number.isFinite(n) && n >= min && n <= max ? n : fallback;
  } catch {
    return fallback;
  }
}

interface RiskSizingCardProps {
  stock: StockPrediction;
  candleInfo: CandlestickEntry | null;
}

export function RiskSizingCard({ stock, candleInfo }: RiskSizingCardProps) {
  const [capital, setCapital] = useState<number>(() =>
    loadNumPref(CAPITAL_KEY, 100_000, 1_000, 1_000_000_000)
  );
  const [riskPct, setRiskPct] = useState<number>(() =>
    loadNumPref(RISK_PCT_KEY, 1.0, 0.1, 10)
  );
  const [atrMult, setAtrMult] = useState<number>(() =>
    loadNumPref(ATR_MULT_KEY, 1.5, 0.5, 5)
  );

  const plan = useMemo(
    () => computeAtrRiskPlan(stock, candleInfo, capital, riskPct, atrMult),
    [stock, candleInfo, capital, riskPct, atrMult]
  );

  if (!plan) return null;

  const updateCapital = (v: number) => {
    const clean = Number.isFinite(v) && v >= 1_000 ? v : 100_000;
    setCapital(clean);
    try {
      localStorage.setItem(CAPITAL_KEY, String(clean));
    } catch {
      // ignore
    }
  };

  const updateRiskPct = (v: number) => {
    const clean = Number.isFinite(v) && v >= 0.1 && v <= 10 ? v : 1.0;
    setRiskPct(clean);
    try {
      localStorage.setItem(RISK_PCT_KEY, String(clean));
    } catch {
      // ignore
    }
  };

  const updateAtrMult = (v: number) => {
    setAtrMult(v);
    try {
      localStorage.setItem(ATR_MULT_KEY, String(v));
    } catch {
      // ignore
    }
  };

  return (
    <section className="dossier-block risk-card" aria-label="ATR Position Sizing">
      <div className="section-head-row">
        <span className="kicker">
          ATR Risk & Sizing ·{" "}
          {plan.direction === "long" ? "Long Setup" : "Short / Hedge Reference"}
        </span>
        <span className="risk-badge">
          {plan.atrPct.toFixed(2)}% ATR
          {plan.atrSource === "forecast-est" ? " (est.)" : ""}
        </span>
      </div>

      <div className="risk-inputs">
        <label className="risk-field">
          <span>Capital (₹)</span>
          <input
            type="number"
            min={1000}
            step={10000}
            value={capital}
            onChange={(e) => updateCapital(Number(e.target.value))}
          />
        </label>
        <label className="risk-field">
          <span>Risk / Trade (%)</span>
          <input
            type="number"
            min={0.1}
            max={5}
            step={0.25}
            value={riskPct}
            onChange={(e) => updateRiskPct(Number(e.target.value))}
          />
        </label>
        <div className="risk-field">
          <span>Stop Band</span>
          <div className="risk-mult-group" role="group" aria-label="ATR Stop Multiplier">
            {[1, 1.5, 2].map((m) => (
              <button
                key={m}
                type="button"
                className={`risk-mult-btn ${atrMult === m ? "active" : ""}`}
                onClick={() => updateAtrMult(m)}
              >
                {m}× ATR
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="risk-metrics-grid">
        <div className="risk-cell">
          <span>Invalidation Stop</span>
          <strong className="text-bear">{formatINR(plan.stopPrice)}</strong>
          <small>-{formatINR(plan.stopDistance)} / sh</small>
        </div>
        <div className="risk-cell">
          <span>Model Target (5D)</span>
          <strong className={plan.direction === "long" ? "text-bull" : "text-bear"}>
            {formatINR(plan.targetPrice)}
          </strong>
          <small>R:R {plan.riskRewardRatio.toFixed(2)} : 1</small>
        </div>
        <div className="risk-cell">
          <span>Suggested Qty</span>
          <strong>{plan.suggestedQty.toLocaleString("en-IN")} sh</strong>
          <small>Risk {formatINR(plan.riskBudgetInr)}</small>
        </div>
        <div className="risk-cell">
          <span>Notional Exposure</span>
          <strong>{formatINR(plan.positionValueInr)}</strong>
          <small>{plan.positionPctOfCap.toFixed(1)}% of capital</small>
        </div>
      </div>

      <p className="risk-disclaimer">
        Research estimate saved locally in your browser · Not financial advice or personalized recommendation.
      </p>
    </section>
  );
}
