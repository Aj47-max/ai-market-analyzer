import {
  type MarketSnapshot,
  type MarketSymbol,
  getMockMarketSnapshot,
  symbolFromInput,
} from "../shared/market";
import { liveDhanMarketService } from "./live-dhan";
import { getYahooSnapshot } from "./yahoo-finance";

export type ProviderMode = "MOCK" | "LIVE" | "YAHOO";

export type DhanProviderConfig = {
  clientId?: string;
  accessToken?: string;
  baseUrl?: string;
};

export type ProviderResponse<T> = {
  provider: "MOCK" | "DHAN" | "YAHOO";
  demo: boolean;
  data: T;
  fetchedAt: number;
};

function getDhanConfig(): DhanProviderConfig {
  return {
    clientId: process.env.DHAN_CLIENT_ID,
    accessToken: process.env.DHAN_ACCESS_TOKEN,
    baseUrl: process.env.DHAN_API_BASE_URL,
  };
}

export function resolveProviderMode(requested?: ProviderMode): ProviderMode {
  if (requested === "LIVE" || requested === "YAHOO") return requested;
  return "MOCK";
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
    if (this.mode === "YAHOO") return { provider: "YAHOO", demo: false, data: await getYahooSnapshot(symbol), fetchedAt: Date.now() };
    const data = await liveDhanMarketService.getSnapshot(symbol);
    return { provider: "DHAN", demo: false, data, fetchedAt: Date.now() };
  }

  async getHistoricalCandles(symbol: MarketSymbol) {
    if (this.mode === "MOCK") return { provider: "MOCK" as const, demo: true, data: getMockMarketSnapshot(symbol).candles, fetchedAt: Date.now() };
    if (this.mode === "YAHOO") return { provider: "YAHOO" as const, demo: false, data: (await getYahooSnapshot(symbol)).candles, fetchedAt: Date.now() };
    const data = await liveDhanMarketService.getCandles(symbol);
    return { provider: "DHAN" as const, demo: false, data, fetchedAt: Date.now() };
  }

  async getOptionChain(symbol: MarketSymbol) {
    if (this.mode === "MOCK") return { provider: "MOCK" as const, demo: true, data: getMockMarketSnapshot(symbol).optionChain, fetchedAt: Date.now() };
    if (this.mode === "YAHOO") return { provider: "YAHOO" as const, demo: false, data: [], fetchedAt: Date.now() };
    const data = await liveDhanMarketService.getOptionChain(symbol);
    return { provider: "DHAN" as const, demo: false, data, fetchedAt: Date.now() };
  }

  async getMarketDepth(symbol: MarketSymbol) {
    if (this.mode === "MOCK") return { provider: "MOCK" as const, demo: true, data: { bids: [], asks: [], symbol }, fetchedAt: Date.now() };
    throw new Error("Live market depth is not enabled yet; no fake depth is returned in LIVE mode.");
  }

  async getInstruments() {
    if (this.mode === "MOCK") return { provider: "MOCK" as const, demo: true, data: ["NIFTY 50", "BANK NIFTY"], fetchedAt: Date.now() };
    if (this.mode === "YAHOO") return { provider: "YAHOO" as const, demo: false, data: ["^NSEI", "^NSEBANK"], fetchedAt: Date.now() };
    const data = await liveDhanMarketService.getInstrumentMappings();
    return { provider: "DHAN" as const, demo: false, data, fetchedAt: Date.now() };
  }
}

export function providerForSymbol(symbol: string | undefined, mode?: ProviderMode) {
  return { provider: new MarketDataProvider(mode), symbol: symbolFromInput(symbol) };
}

export function hasDhanCredentials() {
  const current = getDhanConfig();
  return Boolean(current.clientId && current.accessToken);
}
