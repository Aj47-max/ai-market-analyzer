import type { Express, Request, Response } from "express";
import {
  isMarketOpenInIndia,
  scoreSignal,
  type CandlePoint,
  type IndicatorSnapshot,
  type MarketSnapshot,
  type MarketSymbol,
  type TechnicalLevels,
} from "../shared/market";

const YAHOO_CHART_BASE = "https://query1.finance.yahoo.com/v8/finance/chart";
const YAHOO_SYMBOLS: Record<MarketSymbol, string> = { "NIFTY 50": "^NSEI", "BANK NIFTY": "^NSEBANK" };
const YAHOO_TIMEOUT_MS = 12_000;

type YahooChartResult = {
  meta?: { regularMarketPrice?: number; previousClose?: number; chartPreviousClose?: number; regularMarketTime?: number };
  timestamp?: number[];
  indicators?: { quote?: Array<{ open?: Array<number | null>; high?: Array<number | null>; low?: Array<number | null>; close?: Array<number | null>; volume?: Array<number | null> }> };
};

export class YahooFinanceError extends Error {
  readonly code = "YAHOO_FINANCE_UNAVAILABLE";
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number) {
  return Promise.race([promise, new Promise<never>((_, reject) => setTimeout(() => reject(new YahooFinanceError("Yahoo Finance request timed out")), timeoutMs))]);
}

async function fetchChart(symbol: MarketSymbol): Promise<YahooChartResult> {
  const yahooSymbol = encodeURIComponent(YAHOO_SYMBOLS[symbol]);
  const response = await withTimeout(fetch(`${YAHOO_CHART_BASE}/${yahooSymbol}?range=5d&interval=5m&includePrePost=false&events=div%2Csplits`, { headers: { accept: "application/json", "user-agent": "AI-Market-Analyzer/1.0" } }), YAHOO_TIMEOUT_MS);
  if (!response.ok) throw new YahooFinanceError(`Yahoo Finance returned HTTP ${response.status}`);
  const payload = await response.json() as { chart?: { error?: { description?: string }; result?: YahooChartResult[] } };
  if (payload.chart?.error) throw new YahooFinanceError(payload.chart.error.description || "Yahoo Finance returned an error");
  const result = payload.chart?.result?.[0];
  if (!result) throw new YahooFinanceError("Yahoo Finance returned no chart data");
  return result;
}

function ema(values: number[], period: number) {
  if (!values.length) return 0;
  const multiplier = 2 / (period + 1);
  return values.reduce((previous, value, index) => index === 0 ? value : (value - previous) * multiplier + previous, values[0]);
}

function rsi(values: number[]) {
  if (values.length < 2) return 50;
  const changes = values.slice(1).map((value, index) => value - values[index]);
  const gains = changes.filter((value) => value > 0).reduce((sum, value) => sum + value, 0) / changes.length;
  const losses = changes.filter((value) => value < 0).reduce((sum, value) => sum + Math.abs(value), 0) / changes.length;
  if (!losses) return gains ? 70 : 50;
  return 100 - 100 / (1 + gains / losses);
}

function toCandlePoints(candles: Array<{ timestamp: number; open: number; high: number; low: number; close: number; volume: number }>): CandlePoint[] {
  const closes = candles.map((candle) => candle.close);
  const totalVolume = candles.reduce((sum, candle) => sum + candle.volume, 0);
  let runningValue = 0;
  let runningVolume = 0;
  return candles.slice(-48).map((candle, index) => {
    const absoluteIndex = candles.length - Math.min(candles.length, 48) + index;
    runningValue += candle.close * candle.volume;
    runningVolume += candle.volume;
    const window = closes.slice(Math.max(0, absoluteIndex - 49), absoluteIndex + 1);
    const short = ema(window, 20);
    const long = ema(window, Math.min(50, Math.max(2, window.length)));
    return { label: new Date(candle.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }), price: candle.close, volume: totalVolume ? candle.volume / totalVolume * 100 * candles.length : 0, vwap: runningVolume ? runningValue / runningVolume : candle.close, ema20: short, ema50: long, rsi: rsi(window), macd: short - long };
  });
}

function buildLevels(candles: Array<{ high: number; low: number; close: number }>): TechnicalLevels {
  const recent = candles.slice(-78);
  const latest = recent.at(-1) ?? { high: 0, low: 0, close: 0 };
  const high = Math.max(...recent.map((candle) => candle.high));
  const low = Math.min(...recent.map((candle) => candle.low));
  const step = Math.max(5, Math.round(latest.close * 0.0025 / 5) * 5);
  const pivot = (latest.high + latest.low + latest.close) / 3;
  return { immediateSupport: Math.max(0, pivot - step), strongSupport: low, immediateResistance: pivot + step, strongResistance: high, pivot, previousDayHigh: high, previousDayLow: low, dayHigh: high, dayLow: low };
}

function normalizeCandles(result: YahooChartResult) {
  const timestamps = result.timestamp ?? [];
  const quote = result.indicators?.quote?.[0];
  if (!quote) return [];
  return timestamps.map((timestamp, index) => ({ timestamp: timestamp * 1000, open: quote.open?.[index] ?? 0, high: quote.high?.[index] ?? 0, low: quote.low?.[index] ?? 0, close: quote.close?.[index] ?? 0, volume: quote.volume?.[index] ?? 0 })).filter((candle) => [candle.open, candle.high, candle.low, candle.close].every((value) => Number.isFinite(value) && value > 0));
}

export async function getYahooSnapshot(symbol: MarketSymbol): Promise<MarketSnapshot> {
  const result = await fetchChart(symbol);
  const candles = normalizeCandles(result);
  if (!candles.length) throw new YahooFinanceError("Yahoo Finance returned no usable candles");
  const latest = candles.at(-1)!;
  const previousClose = result.meta?.previousClose || result.meta?.chartPreviousClose || candles.at(-2)?.close || latest.close;
  const candlePoints = toCandlePoints(candles);
  const lastPoint = candlePoints.at(-1)!;
  const indicators: IndicatorSnapshot = { vwap: lastPoint.vwap, ema20: lastPoint.ema20, ema50: lastPoint.ema50, rsi: lastPoint.rsi, macd: lastPoint.macd, volume: lastPoint.volume, openInterest: 0, changeInOpenInterest: 0, putCallRatio: 0, marketBreadthScore: 0 };
  const levels = buildLevels(candles);
  const timestamp = latest.timestamp;
  const marketStatus = isMarketOpenInIndia() ? "OPEN" : "CLOSED";
  const scored = scoreSignal({ symbol, price: latest.close, levels, indicators, breadth: { advancing: 0, declining: 0, unchanged: 0, advanceDeclineRatio: 0 }, marketStatus, timestamp });
  const signal = { ...scored, signal: "WAIT" as const, band: "NO_TRADE" as const, validated: false, validationMessages: [...scored.validationMessages, "Yahoo Finance does not provide option-chain and market-breadth confirmation"] };
  return { symbol, exchange: "NSE", price: result.meta?.regularMarketPrice || latest.close, change: latest.close - previousClose, changePercent: previousClose ? (latest.close - previousClose) / previousClose * 100 : 0, marketStatus, trend: scored.trend, timestamp, isDemo: false, levels, indicators, breadth: { advancing: 0, declining: 0, unchanged: 0, advanceDeclineRatio: 0 }, candles: candlePoints, optionChain: [], signal };
}

export function registerYahooRoutes(app: Express) {
  app.get("/api/yahoo/snapshot", async (request: Request, response: Response) => {
    const symbol: MarketSymbol = request.query.symbol === "BANK NIFTY" ? "BANK NIFTY" : "NIFTY 50";
    try {
      response.json({ provider: "YAHOO", demo: false, delayed: true, data: await getYahooSnapshot(symbol), fetchedAt: Date.now() });
    } catch (error) {
      response.status(503).json({ error: error instanceof Error ? error.message : "Yahoo Finance data is unavailable", code: error instanceof YahooFinanceError ? error.code : "YAHOO_FINANCE_UNAVAILABLE", provider: "YAHOO", demo: false, delayed: true, data: null, fetchedAt: Date.now() });
    }
  });
}

export { normalizeCandles, buildLevels };
