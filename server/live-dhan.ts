import type { Express, Request, Response } from "express";
import WebSocket from "ws";
import {
  getMarketStatusLabel,
  isMarketOpenInIndia,
  scoreSignal,
  type CandlePoint,
  type IndicatorSnapshot,
  type MarketBreadth,
  type MarketSnapshot,
  type MarketSymbol,
  type OptionRow,
  type TechnicalLevels,
} from "../shared/market";
import { publishLiveSignalEvents } from "./signal-alerts";

const DHAN_API_BASE = process.env.DHAN_API_BASE_URL || "https://api.dhan.co/v2";
const DHAN_FEED_BASE = "wss://api-feed.dhan.co";
const MASTER_URL = process.env.DHAN_INSTRUMENT_MASTER_URL || "https://images.dhan.co/api-data/api-scrip-master-detailed.csv";
const OPTION_CACHE_MS = 3_000;
const MASTER_CACHE_MS = 6 * 60 * 60 * 1_000;
const TICK_STALE_MS = 20_000;

type DhanConfig = { clientId?: string; accessToken?: string };

export class DhanHttpError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, message: string, code = "DHAN_REQUEST_FAILED") {
    super(message);
    this.name = "DhanHttpError";
    this.status = status;
    this.code = code;
  }
}

type DhanStatus = {
  connected: boolean;
  clientId: string | null;
  tokenValidity: "valid" | "invalid" | "not_configured";
  dataValidity: "available" | "unavailable" | "requires_subscription" | "not_configured";
  checkedAt: number;
  error?: string;
};

type DhanInstrument = {
  securityId: string;
  exchangeSegment: string;
  instrument: string;
  exchange: string;
  segment: string;
  symbol: string;
  displayName?: string;
  underlyingSymbol?: string;
  underlyingSecurityId?: string;
  expiryDate?: string;
  strikePrice?: number;
  optionType?: "CE" | "PE";
  expiryFlag?: string;
};

type NormalizedDhanTick = {
  symbol: string;
  securityId: string;
  exchangeSegment: string;
  ltp: number;
  open?: number;
  high?: number;
  low?: number;
  close?: number;
  volume?: number;
  oi?: number;
  timestamp: number;
  source: "dhan";
};

type Candle = {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  oi?: number;
};

type OptionSide = {
  average_price?: number;
  greeks?: { delta?: number; theta?: number; gamma?: number; vega?: number };
  implied_volatility?: number;
  last_price?: number;
  oi?: number;
  previous_oi?: number;
  previous_volume?: number;
  security_id?: number;
  top_ask_price?: number;
  top_ask_quantity?: number;
  top_bid_price?: number;
  top_bid_quantity?: number;
  volume?: number;
};

type OptionChainResponse = {
  data?: { last_price?: number; oc?: Record<string, { ce?: OptionSide; pe?: OptionSide }> };
  status?: string;
  errorCode?: string;
  errorMessage?: string;
};

function config(): DhanConfig {
  return { clientId: process.env.DHAN_CLIENT_ID, accessToken: process.env.DHAN_ACCESS_TOKEN };
}

function safeError(error: unknown) {
  if (error instanceof Error) return error.message.replace(/access-token[^\s]*/gi, "access-token [redacted]");
  return "Dhan request failed";
}

function errorCode(error: unknown) {
  return error instanceof DhanHttpError ? error.code : "DHAN_REQUEST_FAILED";
}

function requireConfig() {
  const current = config();
  if (!current.clientId || !current.accessToken) throw new Error("Dhan credentials are not configured. Set DHAN_CLIENT_ID and DHAN_ACCESS_TOKEN on the server.");
  return current as { clientId: string; accessToken: string };
}

async function dhanRequest<T>(path: string, init: { method?: "GET" | "POST"; body?: unknown; includeClientId?: boolean } = {}) {
  const current = requireConfig();
  const response = await fetch(`${DHAN_API_BASE}${path}`, {
    method: init.method || (init.body ? "POST" : "GET"),
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "access-token": current.accessToken,
      ...(init.includeClientId ? { "client-id": current.clientId } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const text = await response.text();
  let payload: unknown = null;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = text; }
  if (!response.ok) {
    const errorMessage = typeof payload === "object" && payload && "errorMessage" in payload ? String((payload as { errorMessage?: unknown }).errorMessage) : `Dhan request failed (${response.status})`;
    const code = response.status === 451 ? "DATA_API_SUBSCRIPTION_REQUIRED" : response.status === 401 || response.status === 403 ? "DHAN_CREDENTIALS_INVALID" : "DHAN_REQUEST_FAILED";
    throw new DhanHttpError(response.status, errorMessage, code);
  }
  return payload as T;
}

export async function getDhanStatus(): Promise<DhanStatus> {
  const current = config();
  const checkedAt = Date.now();
  if (!current.clientId || !current.accessToken) {
    return { connected: false, clientId: current.clientId || null, tokenValidity: "not_configured", dataValidity: "not_configured", checkedAt, error: "DHAN_CLIENT_ID and DHAN_ACCESS_TOKEN are not configured on the server." };
  }
  try {
    await dhanRequest("/profile");
    return { connected: true, clientId: current.clientId, tokenValidity: "valid", dataValidity: "available", checkedAt };
  } catch (error) {
    const credentialError = errorCode(error) === "DHAN_CREDENTIALS_INVALID";
    return { connected: false, clientId: current.clientId, tokenValidity: credentialError ? "invalid" : "valid", dataValidity: errorCode(error) === "DATA_API_SUBSCRIPTION_REQUIRED" ? "requires_subscription" : "unavailable", checkedAt, error: safeError(error) };
  }
}

function parseCsvLine(line: string) {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') { cell += '"'; index += 1; } else quoted = !quoted;
    } else if (char === "," && !quoted) { cells.push(cell); cell = ""; } else cell += char;
  }
  cells.push(cell);
  return cells;
}

function parseCsv(text: string): DhanInstrument[] {
  const lines = text.split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = parseCsvLine(lines[0]).map((header) => header.trim());
  const index = (...names: string[]) => names.map((name) => headers.indexOf(name)).find((value) => value >= 0) ?? -1;
  const securityIndex = index("SECURITY_ID", "SEM_SMST_SECURITY_ID");
  const exchangeSegmentIndex = index("EXCH_ID", "SEM_EXM_EXCH_ID");
  const segmentIndex = index("SEGMENT", "SEM_SEGMENT");
  const instrumentIndex = index("INSTRUMENT", "SEM_INSTRUMENT_NAME");
  const symbolIndex = index("SYMBOL_NAME", "SM_SYMBOL_NAME");
  const displayIndex = index("DISPLAY_NAME", "SEM_CUSTOM_SYMBOL");
  const underlyingSymbolIndex = index("UNDERLYING_SYMBOL");
  const underlyingIdIndex = index("UNDERLYING_SECURITY_ID");
  const expiryIndex = index("SM_EXPIRY_DATE", "SEM_EXPIRY_DATE");
  const strikeIndex = index("STRIKE_PRICE", "SEM_STRIKE_PRICE");
  const optionTypeIndex = index("OPTION_TYPE", "SEM_OPTION_TYPE");
  const expiryFlagIndex = index("EXPIRY_FLAG", "SEM_EXPIRY_FLAG");
  return lines.slice(1).map((line) => {
    const row = parseCsvLine(line);
    const exchange = row[exchangeSegmentIndex] || "";
    const segment = row[segmentIndex] || "";
    const exchangeSegment = exchange === "NSE" && segment === "E" ? "NSE_EQ" : exchange === "NSE" && segment === "D" ? "NSE_FNO" : exchange === "BSE" && segment === "E" ? "BSE_EQ" : exchange === "BSE" && segment === "D" ? "BSE_FNO" : "IDX_I";
    const optionType = row[optionTypeIndex] === "CE" || row[optionTypeIndex] === "PE" ? row[optionTypeIndex] as "CE" | "PE" : undefined;
    const strike = Number(row[strikeIndex]);
    return {
      securityId: row[securityIndex] || "",
      exchangeSegment,
      instrument: row[instrumentIndex] || "",
      exchange,
      segment,
      symbol: row[symbolIndex] || row[displayIndex] || "",
      displayName: row[displayIndex] || undefined,
      underlyingSymbol: row[underlyingSymbolIndex] || undefined,
      underlyingSecurityId: row[underlyingIdIndex] || undefined,
      expiryDate: row[expiryIndex] || undefined,
      strikePrice: Number.isFinite(strike) ? strike : undefined,
      optionType,
      expiryFlag: row[expiryFlagIndex] || undefined,
    } satisfies DhanInstrument;
  }).filter((instrument) => instrument.securityId && instrument.symbol);
}

class InstrumentMaster {
  private instruments: DhanInstrument[] = [];
  private loadedAt = 0;
  private pending?: Promise<DhanInstrument[]>;

  async all() {
    if (this.instruments.length && Date.now() - this.loadedAt < MASTER_CACHE_MS) return this.instruments;
    if (!this.pending) {
      this.pending = fetch(MASTER_URL).then(async (response) => {
        if (!response.ok) throw new Error(`Instrument master unavailable (${response.status})`);
        return parseCsv(await response.text());
      }).then((items) => { this.instruments = items; this.loadedAt = Date.now(); return items; }).finally(() => { this.pending = undefined; });
    }
    return this.pending;
  }

  async resolveIndex(symbol: MarketSymbol) {
    const target = symbol === "NIFTY 50" ? "NIFTY" : "BANKNIFTY";
    const items = await this.all();
    const candidates = items.filter((item) => item.exchangeSegment === "IDX_I" && (item.symbol.toUpperCase() === target || item.displayName?.toUpperCase() === target || item.symbol.toUpperCase().includes(target)));
    const result = candidates.sort((a, b) => Number(a.securityId) - Number(b.securityId))[0];
    if (!result) throw new Error(`No current Dhan index instrument mapping found for ${symbol}`);
    return result;
  }
}

const instrumentMaster = new InstrumentMaster();

function segmentFromCode(code: number) {
  return ({ 0: "IDX_I", 1: "NSE_EQ", 2: "NSE_FNO", 3: "NSE_CURRENCY", 4: "BSE_EQ", 5: "MCX_COMM", 7: "BSE_CURRENCY", 8: "BSE_FNO" } as Record<number, string>)[code] || "UNKNOWN";
}

function readInt32(buffer: Buffer, offset: number) { return buffer.length >= offset + 4 ? buffer.readInt32LE(offset) : undefined; }
function readFloat(buffer: Buffer, offset: number) { return buffer.length >= offset + 4 ? buffer.readFloatLE(offset) : undefined; }

function parseDhanPacket(data: Buffer): NormalizedDhanTick | null {
  if (data.length < 8) return null;
  const responseCode = data.readUInt8(0);
  const exchangeSegment = segmentFromCode(data.readUInt8(3));
  const securityId = String(data.readInt32LE(4));
  const ltp = readFloat(data, 8);
  if (!ltp || !Number.isFinite(ltp)) return null;
  const ltt = readInt32(data, responseCode === 2 ? 12 : 14);
  const timestamp = ltt && ltt > 0 ? ltt * 1_000 : Date.now();
  if (responseCode === 2) return { symbol: securityId, securityId, exchangeSegment, ltp, timestamp, source: "dhan" };
  if (responseCode === 4) return { symbol: securityId, securityId, exchangeSegment, ltp, volume: readInt32(data, 22), open: readFloat(data, 34), close: readFloat(data, 38), high: readFloat(data, 42), low: readFloat(data, 46), timestamp, source: "dhan" };
  if (responseCode === 5) return { symbol: securityId, securityId, exchangeSegment, ltp, oi: readInt32(data, 8), timestamp, source: "dhan" };
  if (responseCode === 8) return { symbol: securityId, securityId, exchangeSegment, ltp, volume: readInt32(data, 22), oi: readInt32(data, 34), open: readFloat(data, 46), close: readFloat(data, 50), high: readFloat(data, 54), low: readFloat(data, 58), timestamp, source: "dhan" };
  return null;
}

class DhanFeed {
  private socket?: WebSocket;
  private stopped = false;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private reconnectAttempt = 0;
  private subscriptions: DhanInstrument[] = [];
  private readonly ticks = new Map<string, NormalizedDhanTick>();
  private readonly listeners = new Set<(tick: NormalizedDhanTick) => void>();

  async start(instruments: DhanInstrument[]) {
    this.stopped = false;
    this.subscriptions = instruments;
    if (!this.socket || this.socket.readyState === WebSocket.CLOSED) this.connect();
  }

  subscribe(listener: (tick: NormalizedDhanTick) => void) { this.listeners.add(listener); return () => this.listeners.delete(listener); }
  latest(securityId: string) { return this.ticks.get(securityId); }

  private connect() {
    const current = config();
    if (!current.clientId || !current.accessToken || this.stopped) return;
    const url = `${DHAN_FEED_BASE}?version=2&token=${encodeURIComponent(current.accessToken)}&clientId=${encodeURIComponent(current.clientId)}&authType=2`;
    const socket = new WebSocket(url);
    this.socket = socket;
    socket.binaryType = "arraybuffer";
    socket.on("open", () => {
      this.reconnectAttempt = 0;
      for (let index = 0; index < this.subscriptions.length; index += 100) {
        const chunk = this.subscriptions.slice(index, index + 100);
        socket.send(JSON.stringify({ RequestCode: 17, InstrumentCount: chunk.length, InstrumentList: chunk.map((item) => ({ ExchangeSegment: item.exchangeSegment, SecurityId: item.securityId })) }));
      }
    });
    socket.on("message", (raw) => {
      const data = Buffer.isBuffer(raw) ? raw : Buffer.from(raw as ArrayBuffer);
      const tick = parseDhanPacket(data);
      if (!tick) return;
      this.ticks.set(tick.securityId, tick);
      this.listeners.forEach((listener) => listener(tick));
    });
    socket.on("close", () => { this.socket = undefined; this.scheduleReconnect(); });
    socket.on("error", () => { socket.close(); });
  }

  private scheduleReconnect() {
    if (this.stopped || this.reconnectTimer) return;
    const delay = Math.min(30_000, 1_000 * 2 ** this.reconnectAttempt++);
    this.reconnectTimer = setTimeout(() => { this.reconnectTimer = undefined; this.connect(); }, delay);
  }
}

const feed = new DhanFeed();
const optionCache = new Map<string, { expiresAt: number; promise: Promise<OptionChainResponse> }>();

function dateParts() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value || "00";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, now: `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}:${get("second")}` };
}

function normalizeCandles(payload: { open?: number[]; high?: number[]; low?: number[]; close?: number[]; volume?: number[]; timestamp?: number[]; open_interest?: number[] }): Candle[] {
  const length = Math.min(payload.open?.length || 0, payload.high?.length || 0, payload.low?.length || 0, payload.close?.length || 0, payload.timestamp?.length || 0);
  return Array.from({ length }, (_, index) => ({ timestamp: Number(payload.timestamp?.[index]) * 1_000, open: Number(payload.open?.[index]), high: Number(payload.high?.[index]), low: Number(payload.low?.[index]), close: Number(payload.close?.[index]), volume: Number(payload.volume?.[index] || 0), oi: Number(payload.open_interest?.[index] || 0) })).filter((candle) => [candle.open, candle.high, candle.low, candle.close].every(Number.isFinite));
}

function ema(values: number[], period: number) {
  if (!values.length) return 0;
  const multiplier = 2 / (period + 1);
  let result = values[0];
  for (const value of values.slice(1)) result = (value - result) * multiplier + result;
  return result;
}

function rsi(values: number[], period = 14) {
  if (values.length < 2) return 50;
  const changes = values.slice(1).map((value, index) => value - values[index]);
  const gains = changes.slice(-period).filter((value) => value > 0).reduce((sum, value) => sum + value, 0);
  const losses = Math.abs(changes.slice(-period).filter((value) => value < 0).reduce((sum, value) => sum + value, 0));
  if (!losses) return 100;
  return 100 - 100 / (1 + gains / losses);
}

function indicators(candles: Candle[]): IndicatorSnapshot {
  const closes = candles.map((candle) => candle.close);
  const volumes = candles.map((candle) => candle.volume);
  const typicalValue = candles.reduce((sum, candle) => sum + (candle.high + candle.low + candle.close) / 3 * candle.volume, 0);
  const totalVolume = volumes.reduce((sum, value) => sum + value, 0);
  const ema20 = ema(closes, 20);
  const ema50 = ema(closes, 50);
  const macd = ema(closes, 12) - ema(closes, 26);
  const averageVolume = volumes.slice(-20).reduce((sum, value) => sum + value, 0) / Math.max(1, volumes.slice(-20).length);
  const latestVolume = volumes.at(-1) || 0;
  return { vwap: totalVolume ? typicalValue / totalVolume : closes.at(-1) || 0, ema20, ema50, rsi: rsi(closes), macd, volume: averageVolume ? Math.min(100, latestVolume / averageVolume * 50) : 0, openInterest: candles.at(-1)?.oi || 0, changeInOpenInterest: (candles.at(-1)?.oi || 0) - (candles.at(-2)?.oi || 0), putCallRatio: 0, marketBreadthScore: 0 };
}

function toCandlePoints(candles: Candle[], liveIndicators: IndicatorSnapshot): CandlePoint[] {
  return candles.slice(-36).map((candle, index) => ({ label: new Date(candle.timestamp).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }), price: candle.close, volume: candle.volume, vwap: liveIndicators.vwap, ema20: liveIndicators.ema20, ema50: liveIndicators.ema50, rsi: liveIndicators.rsi, macd: liveIndicators.macd + index * 0 }));
}

function optionFeedInstruments(response: OptionChainResponse) {
  const chain = response.data?.oc || {};
  const instruments: DhanInstrument[] = [];
  for (const [strike, pair] of Object.entries(chain)) {
    for (const [optionType, side] of [["CE", pair.ce], ["PE", pair.pe]] as const) {
      if (!side?.security_id) continue;
      instruments.push({ securityId: String(side.security_id), exchangeSegment: "NSE_FNO", instrument: "OPTIDX", exchange: "NSE", segment: "D", symbol: `NIFTY ${strike} ${optionType}` });
    }
  }
  return instruments;
}

function parseOptionChain(response: OptionChainResponse): { rows: OptionRow[]; pcr: number; highlights: { callResistance: number; putSupport: number; maxPain: number; highestCallOi: number; highestPutOi: number }; metadata: Record<string, unknown> } {
  const chain = response.data?.oc || {};
  const rows = Object.entries(chain).map(([strikeText, pair]) => {
    const strike = Number(strikeText);
    const ce = pair.ce || {};
    const pe = pair.pe || {};
    return { strike, ceLtp: Number(ce.last_price || 0), ceOi: Number(ce.oi || 0) / 100_000, ceChangeOi: Number((ce.oi || 0) - (ce.previous_oi || 0)) / 100_000, ceVolume: Number(ce.volume || 0), peLtp: Number(pe.last_price || 0), peOi: Number(pe.oi || 0) / 100_000, peChangeOi: Number((pe.oi || 0) - (pe.previous_oi || 0)) / 100_000, peVolume: Number(pe.volume || 0) } satisfies OptionRow;
  }).filter((row) => Number.isFinite(row.strike)).sort((a, b) => a.strike - b.strike);
  const highestCall = [...rows].sort((a, b) => b.ceOi - a.ceOi)[0];
  const highestPut = [...rows].sort((a, b) => b.peOi - a.peOi)[0];
  const totalCall = rows.reduce((sum, row) => sum + row.ceOi, 0);
  const totalPut = rows.reduce((sum, row) => sum + row.peOi, 0);
  const underlying = Number(response.data?.last_price || 0);
  const atm = rows.sort((a, b) => Math.abs(a.strike - underlying) - Math.abs(b.strike - underlying))[0];
  return { rows: rows.sort((a, b) => a.strike - b.strike), pcr: totalCall ? totalPut / totalCall : 0, highlights: { callResistance: highestCall?.strike || 0, putSupport: highestPut?.strike || 0, maxPain: atm?.strike || 0, highestCallOi: highestCall?.ceOi || 0, highestPutOi: highestPut?.peOi || 0 }, metadata: { underlying, atmStrike: atm?.strike || 0, strikes: rows.length } };
}

function aggregateCandles(candles: Candle[], bucketMinutes: number) {
  if (bucketMinutes <= 1) return candles;
  const bucketMs = bucketMinutes * 60_000;
  const buckets = new Map<number, Candle>();
  for (const candle of candles) {
    const bucket = Math.floor(candle.timestamp / bucketMs) * bucketMs;
    const current = buckets.get(bucket);
    if (!current) {
      buckets.set(bucket, { ...candle, timestamp: bucket });
    } else {
      current.high = Math.max(current.high, candle.high);
      current.low = Math.min(current.low, candle.low);
      current.close = candle.close;
      current.volume += candle.volume;
      current.oi = candle.oi;
    }
  }
  return [...buckets.values()].sort((a, b) => a.timestamp - b.timestamp);
}

async function fetchCandles(index: DhanInstrument, requestedInterval = "1") {
  const { date, now } = dateParts();
  const interval = requestedInterval === "3" ? "1" : requestedInterval;
  if (!["1", "5", "15"].includes(interval)) throw new Error("Dhan candle interval must be 1, 3, 5, or 15 minutes");
  const payload = await dhanRequest<{ open?: number[]; high?: number[]; low?: number[]; close?: number[]; volume?: number[]; timestamp?: number[]; open_interest?: number[] }>("/charts/intraday", { method: "POST", body: { securityId: index.securityId, exchangeSegment: index.exchangeSegment, instrument: index.instrument, interval, oi: false, fromDate: `${date} 09:15:00`, toDate: now } });
  return aggregateCandles(normalizeCandles(payload), Number(requestedInterval));
}

async function fetchOptionChain(index: DhanInstrument) {
  const expiryPayload = await dhanRequest<{ data?: string[] }>("/optionchain/expirylist", { method: "POST", includeClientId: true, body: { UnderlyingScrip: Number(index.securityId), UnderlyingSeg: "IDX_I" } });
  const expiry = expiryPayload.data?.[0];
  if (!expiry) throw new Error("Dhan returned no active NIFTY option expiry");
  const key = `${index.securityId}:${expiry}`;
  const cached = optionCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.promise;
  const promise = dhanRequest<OptionChainResponse>("/optionchain", { method: "POST", includeClientId: true, body: { UnderlyingScrip: Number(index.securityId), UnderlyingSeg: "IDX_I", Expiry: expiry } });
  optionCache.set(key, { expiresAt: Date.now() + OPTION_CACHE_MS, promise });
  return promise;
}

function liveLevels(candles: Candle[]): TechnicalLevels {
  const latest: Candle | undefined = candles.length ? candles[candles.length - 1] : undefined;
  const previous: Candle | undefined = candles.length > 1 ? candles[candles.length - 2] : latest;
  const recent = candles.slice(-20);
  const low = recent.length ? Math.min(...recent.map((candle) => candle.low)) : 0;
  const high = recent.length ? Math.max(...recent.map((candle) => candle.high)) : 0;
  const pivotCandle = previous ?? latest;
  const pivot = pivotCandle ? (pivotCandle.high + pivotCandle.low + pivotCandle.close) / 3 : 0;
  const step = latest ? Math.max(5, Math.round(latest.close * 0.0025 / 5) * 5) : 5;
  return { immediateSupport: Math.max(0, pivot - step), strongSupport: Math.max(0, low), immediateResistance: pivot + step, strongResistance: high, pivot, previousDayHigh: previous?.high || 0, previousDayLow: previous?.low || 0, dayHigh: high, dayLow: low };
}

function withLiveValidation(signal: ReturnType<typeof scoreSignal>, hasBreadth: boolean, hasOptions: boolean) {
  const messages = [...signal.validationMessages];
  if (!hasBreadth) messages.push("Market breadth is unavailable from the current Dhan data contract");
  if (!hasOptions) messages.push("Option-chain data is unavailable");
  return { ...signal, signal: "WAIT" as const, band: "NO_TRADE" as const, validated: false, validationMessages: messages };
}

export class LiveDhanMarketService {
  async getInstrumentMappings() {
    const [nifty, bankNifty] = await Promise.all([instrumentMaster.resolveIndex("NIFTY 50"), instrumentMaster.resolveIndex("BANK NIFTY")]);
    return [nifty, bankNifty].map((item) => ({ symbol: item.symbol, displayName: item.displayName, securityId: item.securityId, exchangeSegment: item.exchangeSegment, instrument: item.instrument }));
  }

  async getSnapshot(symbol: MarketSymbol): Promise<MarketSnapshot> {
    const index = await instrumentMaster.resolveIndex(symbol);
    const candles = await fetchCandles(index);
    if (!candles.length) throw new Error("Dhan returned no historical candle data");
    const optionResponse = symbol === "NIFTY 50" ? await fetchOptionChain(index) : null;
    const feedInstruments = optionResponse ? [index, ...optionFeedInstruments(optionResponse)] : [index];
    await feed.start(feedInstruments);
    const tick = feed.latest(index.securityId);
    if (!tick || Date.now() - tick.timestamp > TICK_STALE_MS) throw new Error("Dhan live quote is unavailable or stale");
    const parsedOptions = optionResponse ? parseOptionChain(optionResponse) : { rows: [] as OptionRow[], pcr: 0, highlights: { callResistance: 0, putSupport: 0, maxPain: 0, highestCallOi: 0, highestPutOi: 0 }, metadata: {} };
    const computed = indicators(candles);
    const liveIndicators = { ...computed, putCallRatio: parsedOptions.pcr, marketBreadthScore: 0 };
    const breadth: MarketBreadth = { advancing: 0, declining: 0, unchanged: 0, advanceDeclineRatio: 0 };
    const levels = liveLevels(candles);
    const price = tick.ltp;
    const timestamp = tick.timestamp;
    const rawSignal = scoreSignal({ symbol, price, levels, indicators: liveIndicators, breadth, marketStatus: isMarketOpenInIndia() ? "OPEN" : "CLOSED", timestamp });
    const signal = withLiveValidation(rawSignal, false, parsedOptions.rows.length > 0);
    const previousClose = tick.close || candles.at(-2)?.close || price;
    const snapshot: MarketSnapshot = { symbol, exchange: "NSE", price, change: price - previousClose, changePercent: previousClose ? (price - previousClose) / previousClose * 100 : 0, marketStatus: isMarketOpenInIndia() ? "OPEN" : "CLOSED", trend: signal.trend, timestamp, isDemo: false, levels, indicators: liveIndicators, breadth, candles: toCandlePoints(candles, liveIndicators), optionChain: parsedOptions.rows, signal };
    publishLiveSignalEvents(snapshot);
    return snapshot;
  }

  async getOptionChain(symbol: MarketSymbol) {
    const index = await instrumentMaster.resolveIndex(symbol);
    if (symbol !== "NIFTY 50") return { rows: [] as OptionRow[], metadata: { message: "Dhan option-chain integration is currently enabled for NIFTY 50." } };
    return parseOptionChain(await fetchOptionChain(index));
  }

  async getCandles(symbol: MarketSymbol, interval = "1") {
    return fetchCandles(await instrumentMaster.resolveIndex(symbol), interval);
  }
}

export const liveDhanMarketService = new LiveDhanMarketService();

export function registerDhanRoutes(app: Express) {
  app.get("/api/dhan/status", async (_request, response) => response.json(await getDhanStatus()));
  app.get("/api/dhan/snapshot", async (request, response) => {
    try {
      const symbol = request.query.symbol === "BANK NIFTY" ? "BANK NIFTY" : "NIFTY 50";
      response.json({ provider: "DHAN", demo: false, data: await liveDhanMarketService.getSnapshot(symbol), fetchedAt: Date.now() });
    } catch (error) {
      const dhanError = error instanceof DhanHttpError ? { code: error.code, httpStatus: error.status } : { code: errorCode(error), httpStatus: 503 };
      response.status(503).json({ error: safeError(error), ...dhanError, provider: "DHAN", demo: false, data: null, fetchedAt: Date.now() });
    }
  });
  app.get("/api/dhan/stream", (request: Request, response: Response) => {
    const symbol = request.query.symbol === "BANK NIFTY" ? "BANK NIFTY" : "NIFTY 50";
    response.status(200).set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
    response.flushHeaders();
    const send = (payload: unknown) => response.write(`data: ${JSON.stringify(payload)}\n\n`);
    const unsubscribe = feed.subscribe((tick) => { if ((symbol === "NIFTY 50" && tick.exchangeSegment === "IDX_I") || tick.symbol === symbol) send({ type: "tick", data: tick }); });
    send({ type: "connected", symbol });
    const heartbeat = setInterval(() => response.write(": heartbeat\n\n"), 15_000);
    request.on("close", () => { clearInterval(heartbeat); unsubscribe(); response.end(); });
  });
}

export { parseDhanPacket, parseOptionChain, normalizeCandles, aggregateCandles, segmentFromCode, DhanFeed };
