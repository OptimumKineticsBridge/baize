import { useEffect, useMemo, useRef, useState } from "react";
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type CandlestickData,
  type HistogramData,
  type IChartApi,
  type LineData,
  type MouseEventParams,
  type SeriesMarker,
  type Time,
} from "lightweight-charts";
import { formatINR, formatShortDate } from "../api";
import { tradingViewChartUrl } from "../chartUrl";
import type { ModelType, StockPrediction } from "../types";
import type { ActualCandle, NisonPattern } from "../v3/types";

interface TradingViewCandleChartProps {
  stock: StockPrediction;
  actualCandles?: ActualCandle[];
  modelType: ModelType;
  showMarkers?: boolean;
  primaryPattern?: NisonPattern | null;
  height?: number;
}

interface Palette {
  bg: string;
  text: string;
  grid: string;
  border: string;
  bull: string;
  bear: string;
  bullBody: string;
  bearBody: string;
  forecastBull: string;
  forecastBear: string;
  seal: string;
  gold: string;
  muted: string;
  volNormal: string;
}

function getPalette(theme: "paper" | "ink"): Palette {
  if (theme === "ink") {
    return {
      bg: "#171512",
      text: "#c8c0b0",
      grid: "rgba(236, 230, 216, 0.08)",
      border: "rgba(236, 230, 216, 0.18)",
      bull: "#4fb890",
      bear: "#e36d5d",
      bullBody: "#171512",
      bearBody: "#e36d5d",
      forecastBull: "rgba(79, 184, 144, 0.42)",
      forecastBear: "rgba(227, 109, 93, 0.42)",
      seal: "#e05a47",
      gold: "#d4af57",
      muted: "#8f887b",
      volNormal: "rgba(236, 230, 216, 0.22)",
    };
  }
  return {
    bg: "#f7f3ea",
    text: "#3f3a32",
    grid: "rgba(24, 22, 19, 0.08)",
    border: "rgba(24, 22, 19, 0.18)",
    bull: "#1c6b50",
    bear: "#b83b2a",
    bullBody: "#f7f3ea",
    bearBody: "#b83b2a",
    forecastBull: "rgba(28, 107, 80, 0.35)",
    forecastBear: "rgba(184, 59, 42, 0.35)",
    seal: "#b83b2a",
    gold: "#916f30",
    muted: "#726a5e",
    volNormal: "rgba(24, 22, 19, 0.18)",
  };
}

function readTheme(): "paper" | "ink" {
  return document.documentElement.dataset.theme === "ink" ? "ink" : "paper";
}

interface BarInspect {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
  isForecast: boolean;
}

export function TradingViewCandleChart({
  stock,
  actualCandles = [],
  modelType,
  showMarkers = true,
  primaryPattern = null,
  height = 300,
}: TradingViewCandleChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);

  const actual = useMemo(() => {
    const seen = new Map<string, ActualCandle>();
    for (const c of actualCandles) {
      if (c.date && c.open > 0 && c.high > 0 && c.low > 0 && c.close > 0) {
        seen.set(c.date, c);
      }
    }
    return [...seen.values()].sort((a, b) => a.date.localeCompare(b.date));
  }, [actualCandles]);

  const lastActualDate = actual.length > 0 ? actual[actual.length - 1].date : "";
  const futureForecast = useMemo(
    () =>
      stock.forecast
        .filter((d) => !lastActualDate || d.date > lastActualDate)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [stock.forecast, lastActualDate]
  );

  const inspectByDate = useMemo(() => {
    const map = new Map<string, BarInspect>();
    for (const c of actual) {
      map.set(c.date, {
        date: c.date,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
        isForecast: false,
      });
    }
    for (const f of futureForecast) {
      map.set(f.date, {
        date: f.date,
        open: f.open ?? f.close,
        high: f.high,
        low: f.low,
        close: f.close,
        isForecast: true,
      });
    }
    return map;
  }, [actual, futureForecast]);

  const defaultInspect = useMemo<BarInspect | null>(() => {
    if (actual.length > 0) {
      const c = actual[actual.length - 1];
      return {
        date: c.date,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
        isForecast: false,
      };
    }
    if (futureForecast.length > 0) {
      const f = futureForecast[0];
      return {
        date: f.date,
        open: f.open ?? f.close,
        high: f.high,
        low: f.low,
        close: f.close,
        isForecast: true,
      };
    }
    return null;
  }, [actual, futureForecast]);

  const [hovered, setHovered] = useState<BarInspect | null>(null);
  const activeInspect = hovered ?? defaultInspect;
  const tvChartUrl = useMemo(() => tradingViewChartUrl(stock.symbol), [stock.symbol]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let theme = readTheme();
    let pal = getPalette(theme);

    const chart = createChart(el, {
      autoSize: true,
      height,
      layout: {
        background: { type: ColorType.Solid, color: pal.bg },
        textColor: pal.text,
        fontFamily: "'JetBrains Mono', ui-monospace, monospace",
        fontSize: 10,
      },
      grid: {
        vertLines: { color: pal.grid },
        horzLines: { color: pal.grid },
      },
      rightPriceScale: {
        borderColor: pal.border,
        scaleMargins: { top: 0.14, bottom: actual.length > 0 ? 0.24 : 0.08 },
      },
      timeScale: {
        borderColor: pal.border,
        rightOffset: 2,
        barSpacing: actual.length > 24 ? 10 : 16,
        minBarSpacing: 5,
      },
      crosshair: {
        mode: CrosshairMode.Normal,
      },
      localization: {
        priceFormatter: (p: number) => `₹${p >= 1000 ? p.toFixed(0) : p.toFixed(1)}`,
      },
    });
    chartRef.current = chart;

    const markCount =
      showMarkers && primaryPattern && actual.length > 0
        ? Math.min(primaryPattern.candles, actual.length)
        : 0;
    const patStartIdx = actual.length - markCount;
    const patColor =
      primaryPattern?.bias === "bullish"
        ? pal.bull
        : primaryPattern?.bias === "bearish"
          ? pal.bear
          : pal.gold;

    // 1. Actual daily OHLC candlesticks
    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: pal.bullBody,
      downColor: pal.bearBody,
      borderUpColor: pal.bull,
      borderDownColor: pal.bear,
      wickUpColor: pal.bull,
      wickDownColor: pal.bear,
      borderVisible: true,
      priceLineVisible: false,
      lastValueVisible: actual.length > 0,
    });

    const candleData: CandlestickData<Time>[] = actual.map((c, idx) => {
      const isUp = c.close >= c.open;
      const inPat = markCount > 0 && idx >= patStartIdx;
      return {
        time: c.date as Time,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        color: isUp ? pal.bullBody : pal.bearBody,
        borderColor: inPat ? pal.gold : isUp ? pal.bull : pal.bear,
        wickColor: isUp ? pal.bull : pal.bear,
      };
    });
    candleSeries.setData(candleData);

    // Baseline last-close reference
    candleSeries.createPriceLine({
      price: stock.last_close,
      color: pal.muted,
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: "Last",
    });

    // Pattern markers on actual candles
    const markers: SeriesMarker<Time>[] = [];
    if (markCount > 0 && primaryPattern) {
      for (let idx = patStartIdx; idx < actual.length; idx++) {
        const isLastPat = idx === actual.length - 1;
        markers.push({
          time: actual[idx].date as Time,
          position: primaryPattern.bias === "bearish" ? "aboveBar" : "belowBar",
          color: patColor,
          shape: isLastPat
            ? primaryPattern.bias === "bearish"
              ? "arrowDown"
              : primaryPattern.bias === "bullish"
                ? "arrowUp"
                : "circle"
            : "circle",
          text: isLastPat ? `${primaryPattern.kanji} ${primaryPattern.name}` : "",
          size: isLastPat ? 1.2 : 0.7,
        });
      }
      createSeriesMarkers(candleSeries, markers);
    }

    // 2. Bottom Volume histogram
    if (actual.length > 0) {
      const avgVol =
        actual.reduce((sum, c) => sum + (c.volume || 0), 0) / Math.max(actual.length, 1);
      const volSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: "volume" },
        priceScaleId: "vol",
        lastValueVisible: false,
        priceLineVisible: false,
      });
      chart.priceScale("vol").applyOptions({
        scaleMargins: { top: 0.79, bottom: 0 },
      });
      const volData: HistogramData<Time>[] = actual.map((c) => {
        const isUp = c.close >= c.open;
        const isHighVol = avgVol > 0 && c.volume >= 1.5 * avgVol;
        return {
          time: c.date as Time,
          value: c.volume || 0,
          color: isHighVol ? (isUp ? pal.bull : pal.bear) : pal.volNormal,
        };
      });
      volSeries.setData(volData);
    }

    // 3. AI 5-Day Forecast Overlay
    const accent = stock.pred_return_pct >= 0 ? pal.bull : pal.bear;
    if (futureForecast.length > 0) {
      if (modelType === "ohlc") {
        const fcCandles = chart.addSeries(CandlestickSeries, {
          upColor: pal.forecastBull,
          downColor: pal.forecastBear,
          borderUpColor: pal.bull,
          borderDownColor: pal.bear,
          wickUpColor: pal.bull,
          wickDownColor: pal.bear,
          borderVisible: true,
          priceLineVisible: false,
          lastValueVisible: true,
        });
        fcCandles.setData(
          futureForecast.map((f) => ({
            time: f.date as Time,
            open: f.open ?? f.close,
            high: f.high,
            low: f.low,
            close: f.close,
          }))
        );
        createSeriesMarkers(fcCandles, [
          {
            time: futureForecast[0].date as Time,
            position: "aboveBar",
            color: pal.seal,
            shape: "circle",
            text: "FORECAST",
            size: 0.7,
          },
        ]);
      } else {
        const anchorDate = lastActualDate;
        const medSeries = chart.addSeries(LineSeries, {
          color: accent,
          lineWidth: 2,
          lineStyle: LineStyle.Solid,
          lastValueVisible: true,
          priceLineVisible: false,
        });
        const hiSeries = chart.addSeries(LineSeries, {
          color: accent,
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          lastValueVisible: false,
          priceLineVisible: false,
        });
        const loSeries = chart.addSeries(LineSeries, {
          color: accent,
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          lastValueVisible: false,
          priceLineVisible: false,
        });

        const anchorPt: LineData<Time>[] = anchorDate
          ? [{ time: anchorDate as Time, value: stock.last_close }]
          : [];
        medSeries.setData([
          ...anchorPt,
          ...futureForecast.map((f) => ({
            time: f.date as Time,
            value: f.p50 ?? f.close,
          })),
        ]);
        hiSeries.setData([
          ...anchorPt,
          ...futureForecast.map((f) => ({
            time: f.date as Time,
            value: f.p90 ?? f.high,
          })),
        ]);
        loSeries.setData([
          ...anchorPt,
          ...futureForecast.map((f) => ({
            time: f.date as Time,
            value: f.p10 ?? f.low,
          })),
        ]);
      }
    }

    chart.timeScale().fitContent();

    const onCrosshair = (param: MouseEventParams<Time>) => {
      if (!param.time) {
        setHovered(null);
        return;
      }
      const key = typeof param.time === "string" ? param.time : "";
      setHovered(key ? inspectByDate.get(key) ?? null : null);
    };
    chart.subscribeCrosshairMove(onCrosshair);

    const syncLogoLink = () => {
      const logo = el.querySelector<HTMLAnchorElement>("a#tv-attr-logo");
      if (logo) {
        logo.href = tvChartUrl;
        logo.rel = "noopener noreferrer";
        logo.title = `Open ${stock.symbol} chart on TradingView`;
      }
    };
    syncLogoLink();

    const logoObserver = new MutationObserver(syncLogoLink);
    logoObserver.observe(el, { childList: true });

    // Sync Paper/Ink theme switches dynamically without rebuilding chart
    const mo = new MutationObserver(() => {
      const nextTheme = readTheme();
      if (nextTheme === theme) return;
      theme = nextTheme;
      pal = getPalette(theme);
      chart.applyOptions({
        layout: {
          background: { type: ColorType.Solid, color: pal.bg },
          textColor: pal.text,
        },
        grid: {
          vertLines: { color: pal.grid },
          horzLines: { color: pal.grid },
        },
        rightPriceScale: { borderColor: pal.border },
        timeScale: { borderColor: pal.border },
      });
      syncLogoLink();
    });
    mo.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    return () => {
      logoObserver.disconnect();
      mo.disconnect();
      chart.unsubscribeCrosshairMove(onCrosshair);
      chart.remove();
      chartRef.current = null;
    };
  }, [actual, futureForecast, height, inspectByDate, lastActualDate, modelType, primaryPattern, showMarkers, stock.last_close, stock.pred_return_pct, stock.symbol, tvChartUrl]);

  const pctBar = activeInspect && activeInspect.open > 0
    ? ((activeInspect.close - activeInspect.open) / activeInspect.open) * 100
    : null;

  return (
    <div className="tv-chart-wrap">
      <div className="tv-ohlc-bar">
        {activeInspect ? (
          <span className="tv-ohlc-readout">
            <strong>{formatShortDate(activeInspect.date).toUpperCase()}</strong>
            {activeInspect.isForecast && <em className="tv-fc-tag">EST</em>}
            <span>O {formatINR(activeInspect.open)}</span>
            <span>H {formatINR(activeInspect.high)}</span>
            <span>L {formatINR(activeInspect.low)}</span>
            <span className={pctBar !== null && pctBar >= 0 ? "text-bull" : "text-bear"}>
              C {formatINR(activeInspect.close)}
            </span>
            {typeof activeInspect.volume === "number" && activeInspect.volume > 0 && (
              <span>V {(activeInspect.volume / 1e5).toFixed(1)}L</span>
            )}
          </span>
        ) : (
          <span className="tv-ohlc-readout">Scroll / pinch to zoom · Drag to pan</span>
        )}
        <button
          type="button"
          className="tv-fit-btn"
          onClick={() => chartRef.current?.timeScale().fitContent()}
          title="Reset zoom and fit all bars"
        >
          Fit
        </button>
      </div>
      <div
        ref={containerRef}
        className="tv-chart-canvas"
        style={{ height: `${height}px` }}
        aria-label={`TradingView chart for ${stock.symbol}`}
      />
      <div className="tv-chart-hint">
        <a
          className="tv-chart-link"
          href={tvChartUrl}
          target="_blank"
          rel="noopener noreferrer"
          title={`Open ${stock.symbol} live chart on TradingView`}
        >
          TradingView Lightweight Charts ↗
        </a>
        {" · Drag to pan · Scroll/pinch to zoom · Gold borders mark selected pattern"}
      </div>
    </div>
  );
}
