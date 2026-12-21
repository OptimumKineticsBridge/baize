import { useEffect } from "react";

interface MiniBar {
  o: number;
  h: number;
  l: number;
  c: number;
}

interface GuideEntry {
  id: string;
  name: string;
  japanese: string;
  kanji: string;
  bias: "bullish" | "bearish" | "neutral";
  bars: MiniBar[];
  meaning: string;
  confirmation: string;
  invalidation: string;
}

const GUIDE_ENTRIES: GuideEntry[] = [
  {
    id: "cdlhammer",
    name: "Hammer",
    japanese: "Takuri",
    kanji: "锤子线",
    bias: "bullish",
    bars: [
      { o: 78, h: 82, l: 58, c: 62 },
      { o: 61, h: 65, l: 42, c: 45 },
      { o: 44, h: 48, l: 16, c: 42 },
    ],
    meaning:
      "After a decline, sellers push price sharply lower intraday, but buyers reject the drop and close near the session high. Lower shadow should be at least 2× the real body.",
    confirmation:
      "Next session closes above the Hammer's high, ideally on volume ≥ 1.5× the 20-day average.",
    invalidation: "A close below the Hammer's low cancels the reversal signal.",
  },
  {
    id: "cdlhangingman",
    name: "Hanging Man",
    japanese: "Kubitsuri",
    kanji: "上吊线",
    bias: "bearish",
    bars: [
      { o: 28, h: 48, l: 25, c: 44 },
      { o: 45, h: 68, l: 42, c: 64 },
      { o: 68, h: 72, l: 38, c: 65 },
    ],
    meaning:
      "Identical shape to a Hammer, but appearing after an uptrend. It warns that sellers were able to test much lower prices despite the late recovery.",
    confirmation:
      "Nison stresses confirmation: wait for the next candle to open or close below the Hanging Man's real body.",
    invalidation: "A strong white close above the Hanging Man's high negates it.",
  },
  {
    id: "cdlshootingstar",
    name: "Shooting Star",
    japanese: "Nagareboshi",
    kanji: "流星",
    bias: "bearish",
    bars: [
      { o: 28, h: 46, l: 24, c: 43 },
      { o: 45, h: 64, l: 42, c: 61 },
      { o: 62, h: 90, l: 57, c: 59 },
    ],
    meaning:
      "After an advance, buyers rally sharply intraday but fail to hold the highs, leaving a tall upper shadow and small body near the low.",
    confirmation:
      "Follow-through bearish close below the Shooting Star's low with elevated volume.",
    invalidation: "Decisive close above the tip of the upper shadow.",
  },
  {
    id: "cdlengulfing",
    name: "Bullish & Bearish Engulfing",
    japanese: "Tsutsumi",
    kanji: "吞没",
    bias: "bullish",
    bars: [
      { o: 72, h: 76, l: 54, c: 58 },
      { o: 56, h: 60, l: 44, c: 47 },
      { o: 43, h: 70, l: 40, c: 67 },
    ],
    meaning:
      "A strong real body completely wraps around the prior session's opposite real body, showing a sudden shift in control between buyers and sellers.",
    confirmation:
      "Highest reliability when the engulfing day prints ≥ 1.5× volume and forms after a clear prior trend.",
    invalidation: "Close beyond the far extreme (low for bullish, high for bearish) of the engulfing bar.",
  },
  {
    id: "cdlharami",
    name: "Harami & Harami Cross",
    japanese: "Harami / Yose",
    kanji: "孕线",
    bias: "neutral",
    bars: [
      { o: 25, h: 80, l: 22, c: 76 },
      { o: 56, h: 61, l: 47, c: 50 },
    ],
    meaning:
      "Literally 'pregnant': a small real body (or Doji in a Harami Cross) tucked wholly inside a long prior body. It signals the prior trend is losing momentum.",
    confirmation:
      "Not an entry alone — watch for the third session to break out in the reversal direction.",
    invalidation: "Continuation close beyond the mother candle's extreme.",
  },
  {
    id: "cdlmorningstar",
    name: "Morning Star",
    japanese: "Ake-no-Myojo",
    kanji: "启明星",
    bias: "bullish",
    bars: [
      { o: 82, h: 85, l: 44, c: 48 },
      { o: 40, h: 46, l: 33, c: 37 },
      { o: 42, h: 76, l: 39, c: 72 },
    ],
    meaning:
      "Three-bar bottom reversal: long black decline, small star of indecision at the floor, then a decisive white rally pushing deep into day-1's body.",
    confirmation:
      "Strongest when day-3 closes well above day-1's midpoint on rising volume.",
    invalidation: "Close beneath the middle star's low.",
  },
  {
    id: "cdleveningstar",
    name: "Evening Star",
    japanese: "Yoi-no-Myojo",
    kanji: "黄昏星",
    bias: "bearish",
    bars: [
      { o: 26, h: 66, l: 24, c: 63 },
      { o: 71, h: 78, l: 64, c: 68 },
      { o: 65, h: 68, l: 32, c: 36 },
    ],
    meaning:
      "Mirror top reversal of the Morning Star: long white advance, hesitant star at the peak, then sharp black drop into day-1's body.",
    confirmation:
      "Higher conviction when day-3 prints expanding selling volume and closes below day-1's midpoint.",
    invalidation: "Close above the star's high.",
  },
  {
    id: "cdlpiercing",
    name: "Piercing Line / Dark Cloud",
    japanese: "Kirikomi / Kabuse",
    kanji: "刺透 · 乌云",
    bias: "bullish",
    bars: [
      { o: 80, h: 83, l: 36, c: 40 },
      { o: 31, h: 68, l: 28, c: 65 },
    ],
    meaning:
      "Two-bar counter-attack: opens beyond the prior extreme, then drives more than halfway back into the prior long real body (incomplete engulfing).",
    confirmation:
      "Next candle holding above the midpoint (Piercing) or below it (Dark Cloud) with firm volume.",
    invalidation: "Close breaking past the day-2 opening extreme.",
  },
  {
    id: "cdldoji",
    name: "Doji Family & Rickshaw Man",
    japanese: "Doji / Tonbo / Tohba",
    kanji: "十字星",
    bias: "neutral",
    bars: [
      { o: 50, h: 72, l: 28, c: 50 },
      { o: 72, h: 75, l: 24, c: 72 },
      { o: 26, h: 78, l: 24, c: 26 },
    ],
    meaning:
      "Open equals close — equilibrium between supply and demand. Dragonfly (middle) rejects lows; Gravestone (right) rejects highs; Rickshaw Man has long balanced legs.",
    confirmation:
      "A Doji is a pause warning, never a trade alone. Combine with trend, RSI extreme, and next-bar breakout.",
    invalidation: "Decisive close continuing the prior trend past the Doji's range.",
  },
  {
    id: "cdlmarubozu",
    name: "Marubozu & Belt Hold",
    japanese: "Marubozu / Yorikiri",
    kanji: "光头光脚",
    bias: "bullish",
    bars: [
      { o: 24, h: 80, l: 24, c: 80 },
      { o: 76, h: 76, l: 22, c: 22 },
    ],
    meaning:
      "Pure conviction bars with little or no shadow. Bullish Marubozu means buyers ruled open-to-close; Bearish means sellers dominated.",
    confirmation:
      "High volume validates institutional conviction; midpoint of the Marubozu often acts as future support/resistance.",
    invalidation: "Full retrace closing past the opposite end of the bar.",
  },
];

function MiniDiagram({ bars }: { bars: MiniBar[] }) {
  const w = 96;
  const h = 64;
  const colW = w / (bars.length + 0.8);
  const toY = (v: number) => h - 6 - (v / 100) * (h - 12);

  return (
    <svg className="guide-svg" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true">
      <line x1="6" y1={h / 2} x2={w - 6} y2={h / 2} stroke="var(--rule)" strokeDasharray="2 3" />
      {bars.map((b, i) => {
        const cx = colW * 0.4 + colW * i + colW / 2;
        const isUp = b.c > b.o;
        const isDoji = b.c === b.o;
        const color = isDoji ? "var(--ink)" : isUp ? "var(--bull)" : "var(--bear)";
        const top = Math.min(toY(b.o), toY(b.c));
        const bh = Math.max(Math.abs(toY(b.c) - toY(b.o)), isDoji ? 1.5 : 2.5);
        const bw = 12;
        return (
          <g key={i}>
            <line x1={cx} y1={toY(b.h)} x2={cx} y2={toY(b.l)} stroke={color} strokeWidth="1.4" />
            <rect
              x={cx - bw / 2}
              y={top}
              width={bw}
              height={bh}
              fill={isDoji ? "var(--ink)" : isUp ? "var(--paper-bright)" : "var(--bear)"}
              stroke={color}
              strokeWidth="1.4"
            />
          </g>
        );
      })}
    </svg>
  );
}

interface GuidePageProps {
  focusPatternId: string | null;
  onBack: () => void;
}

export function GuidePage({ focusPatternId, onBack }: GuidePageProps) {
  useEffect(() => {
    if (focusPatternId) {
      const el = document.getElementById(`guide-${focusPatternId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [focusPatternId]);

  return (
    <article className="dossier-page guide-page">
      <div className="dossier-nav">
        <button type="button" className="dossier-back-btn" onClick={onBack}>
          ← Back
        </button>
        <span className="sheet-folio">FIELD GUIDE · STEVE NISON (1991)</span>
      </div>

      <header className="guide-intro">
        <h2>Reading the Candles</h2>
        <p>
          A candlestick pattern is <strong>not a trade signal by itself</strong>.
          In <em>Japanese Candlestick Charting Techniques</em>, a formation only
          earns weight when read alongside <strong>prior trend</strong>,{" "}
          <strong>volume</strong>, and the <strong>confirmation close</strong>{" "}
          that follows.
        </p>

        <div className="guide-rules">
          <div>
            <span className="kicker">01 · Prior Trend</span>
            <p>
              Reversal shapes need something to reverse. A Hammer after a
              decline means absorption; the same shape after a rally is a{" "}
              <em>Hanging Man</em> warning.
            </p>
          </div>
          <div>
            <span className="kicker">02 · Volume Expansion</span>
            <p>
              Look for <strong>≥ 1.5× 20-day average volume</strong> on the
              signal or confirmation day. Thin-volume reversals fail far more
              often.
            </p>
          </div>
          <div>
            <span className="kicker">03 · Next-Bar Confirmation</span>
            <p>
              Wait for the next daily close to break the pattern&apos;s trigger
              price (above high for bullish, below low for bearish). Every
              stock dossier lists these exact levels.
            </p>
          </div>
        </div>
      </header>

      <section className="guide-list">
        {GUIDE_ENTRIES.map((entry) => {
          const highlighted =
            focusPatternId &&
            (focusPatternId === entry.id ||
              (entry.id === "cdldoji" && focusPatternId.includes("doji")) ||
              (entry.id === "cdlharami" && focusPatternId.includes("harami")) ||
              (entry.id === "cdlmarubozu" &&
                (focusPatternId.includes("marubozu") ||
                  focusPatternId.includes("belthold"))) ||
              (entry.id === "cdlpiercing" &&
                (focusPatternId.includes("piercing") ||
                  focusPatternId.includes("darkcloud"))));

          return (
            <div
              key={entry.id}
              id={`guide-${entry.id}`}
              className={`guide-card ${highlighted ? "highlighted" : ""}`}
            >
              <div className="guide-diagram">
                <MiniDiagram bars={entry.bars} />
              </div>
              <div className="guide-body">
                <div className="nison-item-head">
                  <span className="nison-kanji">{entry.kanji}</span>
                  <strong>{entry.name}</strong>
                  <em className="nison-jp">({entry.japanese})</em>
                  <span className={`nison-bias ${entry.bias}`}>
                    {entry.bias.toUpperCase()}
                  </span>
                </div>
                <p className="guide-meaning">{entry.meaning}</p>
                <p className="guide-meta">
                  <strong>Confirm:</strong> {entry.confirmation}
                </p>
                <p className="guide-meta">
                  <strong>Invalidates:</strong> {entry.invalidation}
                </p>
              </div>
            </div>
          );
        })}
      </section>
    </article>
  );
}
