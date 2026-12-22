/** Build a clean NSE chart deep-link on TradingView for a given ticker symbol. */
export function tradingViewChartUrl(symbol: string): string {
  const tvSym = symbol.trim().toUpperCase().replace(/-/g, "_");
  return `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(`NSE:${tvSym}`)}`;
}
