import {
  type MarketSnapshot,
  type MarketSymbol,
  getMockMarketSnapshot,
  symbolFromInput,
} from "../shared/market";

export type ProviderMode = "MOCK" | "LIVE";

export type DhanProviderConfig = {
  clientId?: string;
  accessToken?: string;
  baseUrl?: string;
};

export type ProviderResponse<T> = {
  provider: "MOCK" | "DHAN";
  demo: boolean;
  data: T;
  fetchedAt: number;
};

const DHAN_API_BASE = "https://api.dhan.co/v2";

function getDhanConfig(): DhanProviderConfig {
  return {
    clientId: process.env.DHAN_CLIENT_ID,
    accessToken: process.env.DHAN_ACCESS_TOKEN,
    baseUrl: process.env.DHAN_API_BASE_URL || DHAN_API_BASE,
  };
}

export function resolveProviderMode(requested?: ProviderMode): ProviderMode {
  if (requested === "MOCK") return "MOCK";
  const config = getDhanConfig();
  return requested === "LIVE" && config.clientId && config.accessToken ? "LIVE" : "MOCK";
}

function createDhanHeaders(config: DhanProviderConfig) {
  if (!config.clientId || !config.accessToken) throw new Error("Dhan credentials are not configured on the server");
  return {
    "Content-Type": "application/json",
    "access-token": config.accessToken,
    "client-id": config.clientId,
  };
}

async function dhanRequest<T>(path: string, body?: unknown): Promise<T> {
  const config = getDhanConfig();
  const response = await fetch(`${config.baseUrl}${path}`, {
    method: body ? "POST" : "GET",
    headers: createDhanHeaders(config),
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error(`Dhan request failed with status ${response.status}`);
  return (await response.json()) as T;
}

export class MarketDataProvider {
  readonly mode: ProviderMode;
  constructor(mode?: ProviderMode) {
    this.mode = resolveProviderMode(mode);
  }

  async getQuote(symbol: MarketSymbol): Promise<ProviderResponse<MarketSnapshot>> {
    if (this.mode === "MOCK") {
      return { provider: "MOCK", demo: true, data: getMockMarketSnapshot(symbol), fetchedAt: Date.now() };
    }
    // The adapter deliberately keeps instrument-token resolution server-side. The UI never receives credentials.
    const data = await dhanRequest<MarketSnapshot>("/marketfeed/ltp", { symbol });
    return { provider: "DHAN", demo: false, data, fetchedAt: Date.now() };
  }

  async getHistoricalCandles(symbol: MarketSymbol) {
    if (this.mode === "MOCK") return { provider: "MOCK" as const, demo: true, data: getMockMarketSnapshot(symbol).candles, fetchedAt: Date.now() };
    const data = await dhanRequest<unknown>("/charts/intraday", { symbol });
    return { provider: "DHAN" as const, demo: false, data, fetchedAt: Date.now() };
  }

  async getOptionChain(symbol: MarketSymbol) {
    if (this.mode === "MOCK") return { provider: "MOCK" as const, demo: true, data: getMockMarketSnapshot(symbol).optionChain, fetchedAt: Date.now() };
    const data = await dhanRequest<unknown>("/optionchain", { symbol });
    return { provider: "DHAN" as const, demo: false, data, fetchedAt: Date.now() };
  }

  async getMarketDepth(symbol: MarketSymbol) {
    if (this.mode === "MOCK") return { provider: "MOCK" as const, demo: true, data: { bids: [], asks: [], symbol }, fetchedAt: Date.now() };
    const data = await dhanRequest<unknown>("/marketfeed/quote", { symbol });
    return { provider: "DHAN" as const, demo: false, data, fetchedAt: Date.now() };
  }

  async getInstruments() {
    if (this.mode === "MOCK") return { provider: "MOCK" as const, demo: true, data: ["NIFTY 50", "BANK NIFTY"], fetchedAt: Date.now() };
    const data = await dhanRequest<unknown>("/instrument", undefined);
    return { provider: "DHAN" as const, demo: false, data, fetchedAt: Date.now() };
  }
}

export function providerForSymbol(symbol: string | undefined, mode?: ProviderMode) {
  return { provider: new MarketDataProvider(mode), symbol: symbolFromInput(symbol) };
}
