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
  aliases?: string[];
  bars: MiniBar[];
  meaning: string;
  confirmation: string;
  invalidation: string;
}

const GUIDE_ENTRIES: GuideEntry[] = [
  {
    id: "cdlhammer",
    name: "Hammer & Takuri",
    japanese: "Takuri",
    kanji: "锤子线",
    bias: "bullish",
    aliases: ["Hammer", "Takuri Line", "Matching Low", "Ladder Bottom", "Homing Pigeon"],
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
    id: "cdlinvertedhammer",
    name: "Inverted Hammer",
    japanese: "Tozuchi",
    kanji: "倒锤子",
    bias: "bullish",
    aliases: ["Inverted Hammer", "Unique Three River"],
    bars: [
      { o: 78, h: 82, l: 58, c: 62 },
      { o: 60, h: 64, l: 42, c: 45 },
      { o: 36, h: 68, l: 34, c: 40 },
    ],
    meaning:
      "Appears at bottoming declines: buyers attempt an intraday rally leaving a tall upper shadow above a small real body near the low, probing overhead supply.",
    confirmation:
      "Requires a strong bullish open or close above the Inverted Hammer's real body next session.",
    invalidation: "A close beneath the Inverted Hammer's low confirms continued selling.",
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
      "Wait for the next candle to open or close below the Hanging Man's real body.",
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
    japanese: "Tsutsumi / Kakunin",
    kanji: "吞没",
    bias: "bullish",
    aliases: ["Engulfing", "Three Outside Up/Down", "Counterattack", "Separating Lines"],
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
    aliases: ["Harami", "Harami Cross", "Three Inside Up/Down"],
    bars: [
      { o: 25, h: 80, l: 22, c: 76 },
      { o: 56, h: 61, l: 47, c: 50 },
    ],
    meaning:
      "Literally 'pregnant': a small real body (or Doji in a Harami Cross) tucked wholly inside a long prior body. It signals the prior trend is losing momentum.",
    confirmation:
      "Not an entry alone — watch for the third session (Three Inside) to break out in the reversal direction.",
    invalidation: "Continuation close beyond the mother candle's extreme.",
  },
  {
    id: "cdlmorningstar",
    name: "Morning Star & Doji Star",
    japanese: "Ake-no-Myojo",
    kanji: "启明星",
    bias: "bullish",
    aliases: ["Morning Star", "Morning Doji Star", "Three Stars in South", "Concealing Baby Swallow"],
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
    name: "Evening Star & Two Crows",
    japanese: "Yoi-no-Myojo",
    kanji: "黄昏星",
    bias: "bearish",
    aliases: ["Evening Star", "Evening Doji Star", "Two Crows", "Upside Gap Two Crows"],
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
    id: "cdlabandonedbaby",
    name: "Abandoned Baby & Tri-Star",
    japanese: "Sute-go",
    kanji: "弃婴",
    bias: "neutral",
    aliases: ["Abandoned Baby", "Tri-Star", "Doji Star"],
    bars: [
      { o: 78, h: 82, l: 48, c: 52 },
      { o: 36, h: 42, l: 30, c: 36 },
      { o: 48, h: 76, l: 45, c: 72 },
    ],
    meaning:
      "Rare island reversal where the middle Doji gaps completely clear of the shadows of both neighboring bars, signaling abrupt exhaustion.",
    confirmation:
      "Day-3 breaks strongly away from the isolated Doji with heavy volume.",
    invalidation: "Filling the gap back past the isolated Doji's shadow.",
  },
  {
    id: "cdlpiercing",
    name: "Piercing Line / Dark Cloud",
    japanese: "Kirikomi / Kabuse",
    kanji: "刺透 · 乌云",
    bias: "bullish",
    aliases: ["Piercing Line", "Dark Cloud Cover", "On-Neck", "In-Neck", "Thrusting"],
    bars: [
      { o: 80, h: 83, l: 36, c: 40 },
      { o: 31, h: 68, l: 28, c: 65 },
    ],
    meaning:
      "Two-bar counter-attack: opens beyond the prior extreme, then drives more than halfway back into the prior long real body (On-Neck/In-Neck/Thrusting fail to cross the midpoint and warn of continuation instead).",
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
    aliases: ["Doji", "Dragonfly Doji", "Gravestone Doji", "Long-Legged Doji", "Rickshaw Man"],
    bars: [
      { o: 50, h: 72, l: 28, c: 50 },
      { o: 72, h: 75, l: 24, c: 72 },
      { o: 26, h: 78, l: 24, c: 26 },
    ],
    meaning:
      "Open equals close — equilibrium between supply and demand. Dragonfly (middle) rejects lows; Gravestone (right) rejects highs; Rickshaw Man & Long-Legged Doji show wide volatility ending in balance.",
    confirmation:
      "A Doji is a pause warning, never a trade alone. Combine with trend, RSI extreme, and next-bar breakout.",
    invalidation: "Decisive close continuing the prior trend past the Doji's range.",
  },
  {
    id: "cdlspinningtop",
    name: "Spinning Top",
    japanese: "Koma",
    kanji: "纺锤线",
    bias: "neutral",
    bars: [
      { o: 45, h: 78, l: 22, c: 52 },
      { o: 53, h: 80, l: 25, c: 46 },
    ],
    meaning:
      "Small real body centered between moderate upper and lower shadows, showing neither buyers nor sellers won control during the session.",
    confirmation:
      "Treat as neutral cooling after a run; look for next-day range breakout with rising volume.",
    invalidation: "Immediate trend resumption closing beyond the Spinning Top's high or low.",
  },
  {
    id: "cdlmarubozu",
    name: "Marubozu & Belt Hold",
    japanese: "Marubozu / Yorikiri",
    kanji: "光头光脚",
    bias: "bullish",
    aliases: ["Marubozu", "Closing Marubozu", "Belt Hold", "Stick Sandwich"],
    bars: [
      { o: 24, h: 80, l: 24, c: 80 },
      { o: 76, h: 76, l: 22, c: 22 },
    ],
    meaning:
      "Pure conviction bars with little or no shadow. Bullish Marubozu / Belt Hold means buyers ruled open-to-close; Bearish means sellers dominated.",
    confirmation:
      "High volume validates institutional conviction; midpoint of the Marubozu often acts as future support/resistance.",
    invalidation: "Full retrace closing past the opposite end of the bar.",
  },
  {
    id: "cdl3whitesoldiers",
    name: "Three White Soldiers",
    japanese: "Akasanpei",
    kanji: "红三兵",
    bias: "bullish",
    bars: [
      { o: 24, h: 48, l: 21, c: 45 },
      { o: 43, h: 66, l: 40, c: 63 },
      { o: 61, h: 86, l: 58, c: 83 },
    ],
    meaning:
      "Three consecutive tall white candles each opening within the prior body and closing near its session high — steady institutional accumulation reversing a decline.",
    confirmation:
      "Already high-momentum; wait for shallow pullback holding day-2's midpoint if extended.",
    invalidation: "Close below the first soldier's open.",
  },
  {
    id: "cdl3blackcrows",
    name: "Three Black Crows",
    japanese: "Sanbagarasu",
    kanji: "三只乌鸦",
    bias: "bearish",
    aliases: ["Three Black Crows", "Identical Three Crows"],
    bars: [
      { o: 84, h: 87, l: 60, c: 63 },
      { o: 65, h: 67, l: 42, c: 45 },
      { o: 47, h: 49, l: 22, c: 25 },
    ],
    meaning:
      "Three consecutive long black candles stepping cleanly lower at the close, indicating sustained distribution after an advance.",
    confirmation:
      "Bounces that fail beneath the middle crow's high confirm supply dominance.",
    invalidation: "Recovery close above the first crow's high.",
  },
  {
    id: "cdladvanceblock",
    name: "Advance Block & Stalled Pattern",
    japanese: "Saki-zumaru",
    kanji: "大敌当前",
    bias: "bearish",
    aliases: ["Advance Block", "Stalled Pattern"],
    bars: [
      { o: 24, h: 52, l: 22, c: 49 },
      { o: 47, h: 72, l: 45, c: 64 },
      { o: 63, h: 84, l: 60, c: 70 },
    ],
    meaning:
      "Three rising white bars whose bodies shrink and upper wicks lengthen — buying thrust is fatiguing into overhead supply.",
    confirmation:
      "Bearish reversal candle breaking below the third bar's low.",
    invalidation: "Broad expansion bar closing firmly above bar-3's upper shadow.",
  },
  {
    id: "cdlrisefall3methods",
    name: "Rising / Falling Three Methods & Mat Hold",
    japanese: "Sanpo / Uwa-banare",
    kanji: "三法 · 铺垫",
    bias: "neutral",
    aliases: ["Rising/Falling Three Methods", "Mat Hold", "Three-Line Strike", "Breakaway"],
    bars: [
      { o: 24, h: 68, l: 22, c: 65 },
      { o: 60, h: 62, l: 46, c: 49 },
      { o: 52, h: 88, l: 50, c: 84 },
    ],
    meaning:
      "Trend-continuation pattern: a strong impulse bar followed by compact counter-trend consolidation bars contained within its range, then a breakout bar resuming the primary trend.",
    confirmation:
      "Breakout bar closes beyond bar-1's extreme on expanding volume.",
    invalidation: "Closing beyond the opposite end of bar-1's impulse range.",
  },
  {
    id: "cdlkicking",
    name: "Kicking",
    japanese: "Keri-ashi",
    kanji: "反冲",
    bias: "neutral",
    aliases: ["Kicking", "Kicking By Length"],
    bars: [
      { o: 66, h: 66, l: 34, c: 34 },
      { o: 54, h: 84, l: 54, c: 84 },
    ],
    meaning:
      "Two opposite Marubozu bars separated by a gap — one of the sharpest momentum reversals in candlestick charting.",
    confirmation:
      "The gap itself becomes immediate support/resistance on subsequent sessions.",
    invalidation: "Closing back through the Marubozu gap.",
  },
  {
    id: "cdlhikkake",
    name: "Hikkake Trap",
    japanese: "Hikkake",
    kanji: "陷阱形态",
    bias: "neutral",
    aliases: ["Hikkake", "Hikkake Modified"],
    bars: [
      { o: 34, h: 74, l: 32, c: 68 },
      { o: 60, h: 64, l: 44, c: 48 },
      { o: 47, h: 52, l: 36, c: 39 },
      { o: 44, h: 82, l: 42, c: 78 },
    ],
    meaning:
      "An inside bar triggers a false breakout in one direction before snapping sharply back through the inside bar's opposite extreme — trapping early breakout traders.",
    confirmation:
      "Follow-through close past the mother/inside bar range in the snapback direction.",
    invalidation: "Reversing back across the false-break extreme.",
  },
  {
    id: "cdlgap",
    name: "Tasuki Gap & Gap Side-by-Side",
    japanese: "Uwabanare Tasuki",
    kanji: "跳空缺口",
    bias: "neutral",
    aliases: ["Tasuki Gap", "Gap Side-by-Side White Lines", "Side-by-Side Gap Three Methods"],
    bars: [
      { o: 24, h: 48, l: 22, c: 45 },
      { o: 56, h: 76, l: 54, c: 73 },
      { o: 71, h: 74, l: 58, c: 61 },
    ],
    meaning:
      "Continuation gap formations where a partial counter-bar or paired candle holds above/below the open price gap without filling it.",
    confirmation:
      "As long as the gap stays unfilled on closing basis, the prevailing trend remains intact.",
    invalidation: "Full gap fill closing back into bar-1's range.",
  },
];

/**
 * Exhaustive mapping of all 58 active TA-Lib `CDL*` pattern IDs emitted by
 * `pipeline/nison_patterns.py` to their Guide card ID.
 */
const PATTERN_TO_GUIDE_ID: Record<string, string> = {
  cdl2crows: "cdleveningstar",
  cdl3blackcrows: "cdl3blackcrows",
  cdl3inside: "cdlharami",
  cdl3linestrike: "cdlrisefall3methods",
  cdl3outside: "cdlengulfing",
  cdl3starsinsouth: "cdlmorningstar",
  cdl3whitesoldiers: "cdl3whitesoldiers",
  cdlabandonedbaby: "cdlabandonedbaby",
  cdladvanceblock: "cdladvanceblock",
  cdlbelthold: "cdlmarubozu",
  cdlbreakaway: "cdlrisefall3methods",
  cdlclosingmarubozu: "cdlmarubozu",
  cdlconcealbabyswall: "cdlmorningstar",
  cdlcounterattack: "cdlengulfing",
  cdldarkcloudcover: "cdlpiercing",
  cdldoji: "cdldoji",
  cdldojistar: "cdlabandonedbaby",
  cdldragonflydoji: "cdldoji",
  cdlengulfing: "cdlengulfing",
  cdleveningdojistar: "cdleveningstar",
  cdleveningstar: "cdleveningstar",
  cdlgapsidesidewhite: "cdlgap",
  cdlgravestonedoji: "cdldoji",
  cdlhammer: "cdlhammer",
  cdlhangingman: "cdlhangingman",
  cdlharami: "cdlharami",
  cdlharamicross: "cdlharami",
  cdlhikkake: "cdlhikkake",
  cdlhikkakemod: "cdlhikkake",
  cdlhomingpigeon: "cdlhammer",
  cdlidentical3crows: "cdl3blackcrows",
  cdlinneck: "cdlpiercing",
  cdlinvertedhammer: "cdlinvertedhammer",
  cdlkicking: "cdlkicking",
  cdlkickingbylength: "cdlkicking",
  cdlladderbottom: "cdlhammer",
  cdllongleggeddoji: "cdldoji",
  cdlmarubozu: "cdlmarubozu",
  cdlmatchinglow: "cdlhammer",
  cdlmathold: "cdlrisefall3methods",
  cdlmorningdojistar: "cdlmorningstar",
  cdlmorningstar: "cdlmorningstar",
  cdlonneck: "cdlpiercing",
  cdlpiercing: "cdlpiercing",
  cdlrickshawman: "cdldoji",
  cdlrisefall3methods: "cdlrisefall3methods",
  cdlseparatinglines: "cdlengulfing",
  cdlshootingstar: "cdlshootingstar",
  cdlspinningtop: "cdlspinningtop",
  cdlstalledpattern: "cdladvanceblock",
  cdlsticksandwich: "cdlmarubozu",
  cdltakuri: "cdlhammer",
  cdltasukigap: "cdlgap",
  cdlthrusting: "cdlpiercing",
  cdltristar: "cdlabandonedbaby",
  cdlunique3river: "cdlinvertedhammer",
  cdlupsidegap2crows: "cdleveningstar",
  cdlxsidegap3methods: "cdlgap",
};

export function resolveGuideEntryId(focusPatternId: string | null): string | null {
  if (!focusPatternId) return null;
  const key = focusPatternId.trim().toLowerCase();
  if (PATTERN_TO_GUIDE_ID[key]) return PATTERN_TO_GUIDE_ID[key];
  if (GUIDE_ENTRIES.some((e) => e.id === key)) return key;
  if (key.includes("doji")) return "cdldoji";
  if (key.includes("harami")) return "cdlharami";
  if (key.includes("marubozu") || key.includes("belthold")) return "cdlmarubozu";
  if (key.includes("piercing") || key.includes("darkcloud") || key.includes("neck")) return "cdlpiercing";
  if (key.includes("crow")) return "cdl3blackcrows";
  if (key.includes("soldier")) return "cdl3whitesoldiers";
  if (key.includes("gap")) return "cdlgap";
  return null;
}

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
  const targetEntryId = resolveGuideEntryId(focusPatternId);

  useEffect(() => {
    if (targetEntryId) {
      let raf2 = 0;
      const raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(() => {
          const el = document.getElementById(`guide-${targetEntryId}`);
          if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        });
      });
      return () => {
        cancelAnimationFrame(raf1);
        if (raf2) cancelAnimationFrame(raf2);
      };
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [targetEntryId, focusPatternId]);

  return (
    <article className="dossier-page guide-page">
      <div className="dossier-nav">
        <button type="button" className="dossier-back-btn" onClick={onBack}>
          ← Back
        </button>
        <span className="sheet-folio">CANDLESTICK FIELD GUIDE · TA-LIB (58 PATTERNS)</span>
      </div>

      <header className="guide-intro">
        <h2>Reading the Candles</h2>
        <p>
          A candlestick pattern is <strong>not a trade signal by itself</strong>.
          In classical Japanese candlestick analysis, a formation only earns weight
          when read alongside <strong>prior trend</strong>, <strong>volume</strong>,
          and the <strong>confirmation close</strong> that follows.
        </p>

        <div className="guide-rules">
          <div>
            <span className="kicker">01 · Prior Trend</span>
            <p>
              Reversal shapes need something to reverse. A Hammer after a decline
              means absorption; the same shape after a rally is a{" "}
              <em>Hanging Man</em> warning.
            </p>
          </div>
          <div>
            <span className="kicker">02 · Volume Expansion</span>
            <p>
              Look for <strong>≥ 1.5× 20-day average volume</strong> on the
              signal or confirmation day. Thin-volume reversals fail far more often.
            </p>
          </div>
          <div>
            <span className="kicker">03 · Next-Bar Confirmation</span>
            <p>
              Wait for the next daily close to break the pattern&apos;s trigger
              price (above high for bullish, below low for bearish). Every stock
              dossier lists these exact levels.
            </p>
          </div>
        </div>
      </header>

      <section className="guide-list">
        {GUIDE_ENTRIES.map((entry) => {
          const highlighted = targetEntryId === entry.id;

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
                {highlighted && focusPatternId && targetEntryId !== focusPatternId.toLowerCase() && (
                  <p className="guide-meta">
                    <strong>Matched Pattern:</strong>{" "}
                    <code>{focusPatternId.toUpperCase()}</code>
                  </p>
                )}
                {entry.aliases && entry.aliases.length > 0 && (
                  <p className="guide-meta">
                    <strong>Covers:</strong> {entry.aliases.join(" · ")}
                  </p>
                )}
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
