export type MarketSymbol = "NIFTY 50" | "BANK NIFTY";
export type MarketStatus = "OPEN" | "CLOSED";
export type Trend = "BULLISH" | "BEARISH" | "SIDEWAYS";
export type SignalAction = "BUY_CALL" | "BUY_PUT" | "WAIT" | "NO_TRADE";
export type SignalBand = "STRONG" | "ACTIONABLE" | "WEAK" | "NO_TRADE";

export type TechnicalLevels = {
  immediateSupport: number;
  strongSupport: number;
  immediateResistance: number;
  strongResistance: number;
  pivot: number;
  previousDayHigh: number;
  previousDayLow: number;
  dayHigh: number;
  dayLow: number;
};

export type IndicatorSnapshot = {
  vwap: number;
  ema20: number;
  ema50: number;
  rsi: number;
  macd: number;
  volume: number;
  openInterest: number;
  changeInOpenInterest: number;
  putCallRatio: number;
  marketBreadthScore: number;
};

export type CandlePoint = {
  label: string;
  price: number;
  volume: number;
  vwap: number;
  ema20: number;
  ema50: number;
  rsi: number;
  macd: number;
};

export type OptionRow = {
  strike: number;
  ceLtp: number;
  ceOi: number;
  ceChangeOi: number;
  ceVolume: number;
  peLtp: number;
  peOi: number;
  peChangeOi: number;
  peVolume: number;
};

export type MarketBreadth = {
  advancing: number;
  declining: number;
  unchanged: number;
  advanceDeclineRatio: number;
};

export type SignalAnalysis = {
  trend: Trend;
  signal: SignalAction;
  band: SignalBand;
  confidence: number;
  entry: number;
  stopLoss: number;
  target1: number;
  target2: number;
  riskReward: number;
  reasons: string[];
  scoreBreakdown: Record<string, number>;
  contradictorySignals: string[];
  validated: boolean;
  validationMessages: string[];
  generatedAt: number;
};

export type MarketSnapshot = {
  symbol: MarketSymbol;
  exchange: "NSE";
  price: number;
  change: number;
  changePercent: number;
  marketStatus: MarketStatus;
  trend: Trend;
  timestamp: number;
  isDemo: boolean;
  levels: TechnicalLevels;
  indicators: IndicatorSnapshot;
  breadth: MarketBreadth;
  candles: CandlePoint[];
  optionChain: OptionRow[];
  signal: SignalAnalysis;
};

const NOW = Date.now();

const makeCandleSeries = (base: number, bullish: boolean): CandlePoint[] => {
  const offsets = bullish ? [-110, -74, -88, -34, -52, -12, 14, 4, 38, 66, 54, 95] : [100, 76, 92, 42, 52, 24, 12, -10, 5, -18, -32, -48];
  return offsets.map((offset, index) => {
    const price = base + offset;
    return {
      label: `${9 + Math.floor(index / 2)}:${index % 2 ? "45" : "15"}`,
      price,
      volume: 48 + ((index * 13) % 42) + (bullish && index > 6 ? 12 : 0),
      vwap: base - 18 + index * (bullish ? 3 : -1),
      ema20: base - 32 + index * (bullish ? 4 : 1),
      ema50: base - 54 + index * (bullish ? 2 : 2),
      rsi: bullish ? 54 + index * 1.2 : 48 - index * 0.7,
      macd: bullish ? -8 + index * 1.9 : 8 - index * 1.3,
    };
  });
};

const makeOptionChain = (price: number, step: number): OptionRow[] => {
  const center = Math.round(price / step) * step;
  return [-3, -2, -1, 0, 1, 2, 3].map((distance) => {
    const strike = center + distance * step;
    const distanceRatio = Math.abs(distance);
    return {
      strike,
      ceLtp: Math.max(42, 286 - distanceRatio * 56 + (distance < 0 ? 18 : 0)),
      ceOi: distance === 2 ? 8.42 : distance === 1 ? 6.75 : 2.4 + (3 - distanceRatio) * 0.45,
      ceChangeOi: distance === 2 ? 1.42 : distance === 1 ? 0.74 : -0.12 + distanceRatio * 0.08,
      ceVolume: 118 + (3 - distanceRatio) * 42,
      peLtp: Math.max(39, 272 - distanceRatio * 51 + (distance > 0 ? 18 : 0)),
      peOi: distance === -2 ? 9.18 : distance === -1 ? 7.24 : 2.7 + (3 - distanceRatio) * 0.38,
      peChangeOi: distance === -2 ? 1.86 : distance === -1 ? 0.92 : -0.08 + distanceRatio * 0.11,
      peVolume: 132 + (3 - distanceRatio) * 38,
    };
  });
};

const buildMockSnapshot = (symbol: MarketSymbol): MarketSnapshot => {
  const isNifty = symbol === "NIFTY 50";
  const price = isNifty ? 24032.5 : 51842.1;
  const step = isNifty ? 50 : 100;
  const bullish = true;
  const levels: TechnicalLevels = isNifty
    ? {
        immediateSupport: 23900,
        strongSupport: 23850,
        immediateResistance: 24050,
        strongResistance: 24100,
        pivot: 23972,
        previousDayHigh: 24012,
        previousDayLow: 23798,
        dayHigh: 24068,
        dayLow: 23884,
      }
    : {
        immediateSupport: 51520,
        strongSupport: 51300,
        immediateResistance: 52000,
        strongResistance: 52280,
        pivot: 51780,
        previousDayHigh: 51940,
        previousDayLow: 51180,
        dayHigh: 52042,
        dayLow: 51460,
      };
  const indicators: IndicatorSnapshot = isNifty
    ? {
        vwap: 23954,
        ema20: 23918,
        ema50: 23882,
        rsi: 64,
        macd: 18.4,
        volume: 78,
        openInterest: 8.42,
        changeInOpenInterest: 1.42,
        putCallRatio: 1.18,
        marketBreadthScore: 72,
      }
    : {
        vwap: 51738,
        ema20: 51640,
        ema50: 51584,
        rsi: 61,
        macd: 42.7,
        volume: 74,
        openInterest: 5.84,
        changeInOpenInterest: 0.92,
        putCallRatio: 1.08,
        marketBreadthScore: 68,
      };
  const breadth = isNifty
    ? { advancing: 34, declining: 16, unchanged: 0, advanceDeclineRatio: 2.13 }
    : { advancing: 9, declining: 3, unchanged: 0, advanceDeclineRatio: 3 };
  const candles = makeCandleSeries(price, bullish);
  const analysis = scoreSignal({ symbol, price, levels, indicators, breadth, marketStatus: "OPEN", timestamp: NOW });
  return {
    symbol,
    exchange: "NSE",
    price,
    change: isNifty ? 118.35 : 284.6,
    changePercent: isNifty ? 0.49 : 0.55,
    marketStatus: "OPEN",
    trend: analysis.trend,
    timestamp: NOW,
    isDemo: true,
    levels,
    indicators,
    breadth,
    candles,
    optionChain: makeOptionChain(price, step),
    signal: analysis,
  };
};

export const MOCK_MARKET_SNAPSHOTS: Record<MarketSymbol, MarketSnapshot> = {
  "NIFTY 50": buildMockSnapshot("NIFTY 50"),
  "BANK NIFTY": buildMockSnapshot("BANK NIFTY"),
};

export function getMockMarketSnapshot(symbol: MarketSymbol): MarketSnapshot {
  const snapshot = MOCK_MARKET_SNAPSHOTS[symbol];
  return { ...snapshot, timestamp: Date.now(), signal: { ...snapshot.signal, generatedAt: Date.now() } };
}

export function scoreSignal(input: {
  symbol: MarketSymbol;
  price: number;
  levels: TechnicalLevels;
  indicators: IndicatorSnapshot;
  breadth: MarketBreadth;
  marketStatus: MarketStatus;
  timestamp: number;
}): SignalAnalysis {
  const { price, levels, indicators, breadth, marketStatus, timestamp } = input;
  const priceAction = price >= levels.pivot ? 78 : 42;
  const breakout = price >= levels.immediateResistance ? 88 : price > levels.pivot ? 72 : 38;
  const vwap = price >= indicators.vwap ? 82 : 36;
  const ema = indicators.ema20 >= indicators.ema50 ? 84 : 35;
  const rsi = indicators.rsi >= 55 && indicators.rsi <= 72 ? 78 : indicators.rsi < 45 ? 32 : 58;
  const macd = indicators.macd > 0 ? 76 : 34;
  const volume = indicators.volume >= 65 ? 74 : 44;
  const openInterest = indicators.changeInOpenInterest >= 0 ? 72 : 40;
  const pcr = indicators.putCallRatio >= 1 ? 74 : 42;
  const breadthScore = indicators.marketBreadthScore;
  const previousLevels = price >= levels.previousDayHigh ? 82 : price >= levels.previousDayLow ? 64 : 38;
  const intradayTrend = breadth.advanceDeclineRatio >= 1.5 ? 80 : 42;
  const scoreBreakdown = {
    "Price action": priceAction,
    "S/R breakout": breakout,
    VWAP: vwap,
    "EMA 20/50": ema,
    RSI: rsi,
    MACD: macd,
    Volume: volume,
    "Open interest": openInterest,
    "Put-call ratio": pcr,
    "Market breadth": breadthScore,
    "Previous levels": previousLevels,
    "Intraday trend": intradayTrend,
  };
  const weights = {
    "Price action": 0.12,
    "S/R breakout": 0.12,
    VWAP: 0.08,
    "EMA 20/50": 0.1,
    RSI: 0.07,
    MACD: 0.08,
    Volume: 0.08,
    "Open interest": 0.08,
    "Put-call ratio": 0.07,
    "Market breadth": 0.08,
    "Previous levels": 0.05,
    "Intraday trend": 0.07,
  };
  const confidence = Math.round(Object.entries(scoreBreakdown).reduce((total, [key, value]) => total + value * weights[key as keyof typeof weights], 0));
  const bullish = confidence >= 65;
  const trend: Trend = confidence >= 65 ? "BULLISH" : confidence <= 42 ? "BEARISH" : "SIDEWAYS";
  const band: SignalBand = confidence >= 80 ? "STRONG" : confidence >= 65 ? "ACTIONABLE" : confidence >= 50 ? "WEAK" : "NO_TRADE";
  const signal: SignalAction = confidence >= 65 ? "BUY_CALL" : confidence <= 42 ? "BUY_PUT" : confidence < 50 ? "NO_TRADE" : "WAIT";
  const entry = bullish ? levels.immediateResistance : levels.immediateSupport;
  const stopLoss = bullish ? levels.immediateSupport + 80 : levels.immediateResistance - 80;
  const target1 = bullish ? levels.strongResistance : levels.strongSupport;
  const target2 = bullish ? levels.strongResistance + (levels.strongResistance - levels.immediateResistance) * 2 : levels.strongSupport - (levels.immediateSupport - levels.strongSupport) * 2;
  const risk = Math.abs(entry - stopLoss);
  const riskReward = Number((Math.abs(target2 - entry) / Math.max(risk, 1)).toFixed(1));
  const reasons = [
    price >= levels.pivot ? "Price is holding above pivot" : "Price is below pivot",
    price >= indicators.vwap ? "Price above VWAP" : "Price below VWAP",
    indicators.ema20 >= indicators.ema50 ? "EMA 20 above EMA 50" : "EMA trend is negative",
    indicators.rsi >= 55 ? "RSI confirms momentum" : "RSI is not confirming momentum",
    indicators.volume >= 65 ? "Volume confirmation" : "Volume is muted",
    indicators.putCallRatio >= 1 ? "Option chain PCR supports buyers" : "Option chain PCR is cautious",
  ];
  const contradictorySignals = indicators.rsi > 74 ? ["RSI is approaching an overbought zone"] : [];
  const validation = validateSignal({ marketStatus, timestamp, price, indicators, riskReward, contradictorySignals });
  return {
    trend,
    signal: validation.validated ? signal : "WAIT",
    band: validation.validated ? band : "WEAK",
    confidence,
    entry,
    stopLoss,
    target1,
    target2,
    riskReward,
    reasons,
    scoreBreakdown,
    contradictorySignals,
    validated: validation.validated,
    validationMessages: validation.messages,
    generatedAt: timestamp,
  };
}

export function validateSignal(input: {
  marketStatus: MarketStatus;
  timestamp: number;
  price: number;
  indicators: IndicatorSnapshot;
  riskReward: number;
  contradictorySignals: string[];
}) {
  const messages: string[] = [];
  if (input.marketStatus !== "OPEN") messages.push("Market is closed");
  if (Date.now() - input.timestamp > 15 * 60 * 1000) messages.push("Market data is stale");
  if (!Number.isFinite(input.price) || input.price <= 0) messages.push("Price data is invalid");
  if (![input.indicators.vwap, input.indicators.ema20, input.indicators.ema50, input.indicators.rsi, input.indicators.macd].every(Number.isFinite)) messages.push("Required indicators are unavailable");
  if (input.riskReward < 1.5) messages.push("Risk/reward is below the minimum 1:1.5 threshold");
  if (input.contradictorySignals.length > 1) messages.push("Major indicators are contradictory");
  return { validated: messages.length === 0, messages };
}

export function formatIndianNumber(value: number, decimals = 2) {
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: decimals, minimumFractionDigits: decimals }).format(value);
}

export function formatCompact(value: number) {
  return value >= 100 ? `${value.toFixed(1)}L` : `${value.toFixed(2)}L`;
}

export function getMarketStatusLabel(snapshot: MarketSnapshot) {
  return snapshot.isDemo ? "DEMO DATA" : snapshot.marketStatus;
}

export const SAFETY_COPY = "Trading involves risk. AI signals are informational and are not guaranteed.";

export const ALERT_TYPES = ["Breakout", "Breakdown", "BUY signal", "SELL signal", "Stop loss", "Target 1", "Target 2"] as const;
export type AlertType = (typeof ALERT_TYPES)[number];

export type NotificationPreferences = Record<AlertType, boolean>;

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  Breakout: true,
  Breakdown: true,
  "BUY signal": true,
  "SELL signal": true,
  "Stop loss": false,
  "Target 1": false,
  "Target 2": false,
};

export function normalizeNotificationPreferences(input?: Partial<NotificationPreferences> | null): NotificationPreferences {
  return ALERT_TYPES.reduce((result, alertType) => {
    result[alertType] = input?.[alertType] ?? DEFAULT_NOTIFICATION_PREFERENCES[alertType];
    return result;
  }, {} as NotificationPreferences);
}

export type LocalSettings = {
  mode: "MOCK" | "LIVE" | "YAHOO";
  riskPerTrade: number;
  maximumTradesPerDay: number;
  minimumConfidence: number;
  minimumRiskReward: number;
  notificationsEnabled: boolean;
};

export const DEFAULT_SETTINGS: LocalSettings = {
  mode: "YAHOO",
  riskPerTrade: 1,
  maximumTradesPerDay: 3,
  minimumConfidence: 65,
  minimumRiskReward: 1.5,
  notificationsEnabled: true,
};

export const INDIA_MARKET_STATUS_NOTE = "NSE hours: 09:15–15:30 IST on trading days; Muhurat sessions are separately configured";

export type IndiaMarketHoliday = { date: string; name: string; segment: "NSE_EQUITY" };

/** Versioned NSE equity holiday snapshot. Refresh this list when NSE publishes the next circular. */
export const INDIA_MARKET_HOLIDAYS_2026: readonly IndiaMarketHoliday[] = [
  { date: "2026-01-15", name: "Municipal Corporation Elections in Maharashtra", segment: "NSE_EQUITY" },
  { date: "2026-01-26", name: "Republic Day", segment: "NSE_EQUITY" },
  { date: "2026-03-03", name: "Holi", segment: "NSE_EQUITY" },
  { date: "2026-03-26", name: "Shri Ram Navami", segment: "NSE_EQUITY" },
  { date: "2026-03-31", name: "Shri Mahavir Jayanti", segment: "NSE_EQUITY" },
  { date: "2026-04-03", name: "Good Friday", segment: "NSE_EQUITY" },
  { date: "2026-04-14", name: "Dr. Baba Saheb Ambedkar Jayanti", segment: "NSE_EQUITY" },
  { date: "2026-05-01", name: "Maharashtra Day", segment: "NSE_EQUITY" },
  { date: "2026-05-28", name: "Bakri Eid", segment: "NSE_EQUITY" },
  { date: "2026-06-26", name: "Muharram", segment: "NSE_EQUITY" },
  { date: "2026-09-14", name: "Ganesh Chaturthi", segment: "NSE_EQUITY" },
  { date: "2026-10-02", name: "Mahatma Gandhi Jayanti", segment: "NSE_EQUITY" },
  { date: "2026-10-20", name: "Dussehra", segment: "NSE_EQUITY" },
  { date: "2026-11-10", name: "Diwali-Balipratipada", segment: "NSE_EQUITY" },
  { date: "2026-11-24", name: "Prakash Gurpurb Sri Guru Nanak Dev", segment: "NSE_EQUITY" },
  { date: "2026-12-25", name: "Christmas", segment: "NSE_EQUITY" },
] as const;

export type MuhuratTradingSession = { date: string; startMinutes: number; endMinutes: number; name: string };

/** NSE announces exact Muhurat timings separately; this entry is intentionally disabled until configured. */
export const MUHURAT_TRADING_2026: MuhuratTradingSession = {
  date: "2026-11-08",
  startMinutes: 0,
  endMinutes: 0,
  name: "Diwali Laxmi Pujan (Muhurat Trading; timings pending NSE announcement)",
};

function indiaDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? "";
  return { dateKey: `${get("year")}-${get("month")}-${get("day")}`, weekday: get("weekday"), totalMinutes: Number(get("hour")) * 60 + Number(get("minute")) };
}

export function getIndiaMarketHoliday(date = new Date()) {
  const { dateKey } = indiaDateParts(date);
  return INDIA_MARKET_HOLIDAYS_2026.find((holiday) => holiday.date === dateKey);
}

export function isIndiaMarketHoliday(date = new Date()) {
  return Boolean(getIndiaMarketHoliday(date));
}

export function isMarketOpenInIndia(date = new Date(), muhuratSession: MuhuratTradingSession | null = MUHURAT_TRADING_2026) {
  const { dateKey, weekday, totalMinutes } = indiaDateParts(date);
  if (muhuratSession && dateKey === muhuratSession.date && muhuratSession.endMinutes > muhuratSession.startMinutes) {
    return totalMinutes >= muhuratSession.startMinutes && totalMinutes <= muhuratSession.endMinutes;
  }
  if (["Sat", "Sun"].includes(weekday) || isIndiaMarketHoliday(date)) return false;
  return totalMinutes >= 555 && totalMinutes <= 930;
}

export type MarketProviderName = "MOCK" | "DHAN";

export type MarketProviderEndpoint = "quote" | "candles" | "optionChain" | "marketDepth" | "instruments";

export const DHAN_ENDPOINTS: Record<MarketProviderEndpoint, string> = {
  quote: "/api/market/quote",
  candles: "/api/market/candles",
  optionChain: "/api/market/option-chain",
  marketDepth: "/api/market/depth",
  instruments: "/api/market/instruments",
};

export const SUPPORTED_SYMBOLS: MarketSymbol[] = ["NIFTY 50", "BANK NIFTY"];

export const DATA_MODEL_VERSION = "mock-v1";

export const EMPTY_OPTION_CHAIN: OptionRow[] = [];

export function symbolFromInput(value: string | undefined): MarketSymbol {
  return value === "BANK NIFTY" ? "BANK NIFTY" : "NIFTY 50";
}

export function getSignalLabel(signal: SignalAction) {
  if (signal === "BUY_CALL") return "BUY CALL";
  if (signal === "BUY_PUT") return "BUY PUT";
  if (signal === "NO_TRADE") return "NO TRADE";
  return "WAIT";
}

export function getTrendColor(trend: Trend) {
  if (trend === "BULLISH") return "#35D07F";
  if (trend === "BEARISH") return "#FF6F78";
  return "#F5B942";
}

export const DEMO_DATA_NOTICE = "DEMO DATA · Replace with Dhan credentials to enable live provider responses.";

export function getOptionHighlights(chain: OptionRow[]) {
  if (!chain.length) return { callResistance: 0, putSupport: 0, maxPain: 0, highestCallOi: 0, highestPutOi: 0 };
  const highestCall = [...chain].sort((a, b) => b.ceOi - a.ceOi)[0];
  const highestPut = [...chain].sort((a, b) => b.peOi - a.peOi)[0];
  return {
    callResistance: highestCall.strike,
    putSupport: highestPut.strike,
    maxPain: chain[Math.floor(chain.length / 2)].strike,
    highestCallOi: highestCall.strike,
    highestPutOi: highestPut.strike,
  };
}

export function getChartSeries(snapshot: MarketSnapshot, metric: "price" | "volume" | "vwap" | "ema20" | "ema50" | "rsi" | "macd") {
  return snapshot.candles.map((candle) => candle[metric]);
}

export function normalizeDhanQuote(payload: { last_price: number; net_change?: number; percent_change?: number; timestamp?: number }, symbol: MarketSymbol): MarketSnapshot {
  const base = getMockMarketSnapshot(symbol);
  return { ...base, price: payload.last_price, change: payload.net_change ?? 0, changePercent: payload.percent_change ?? 0, timestamp: payload.timestamp ?? Date.now(), isDemo: false };
}
