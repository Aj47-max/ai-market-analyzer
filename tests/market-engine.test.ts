import { describe, expect, it } from "vitest";
import {
  getMockMarketSnapshot,
  getOptionHighlights,
  scoreSignal,
  validateSignal,
} from "../shared/market";
import { aggregateCandles, DhanHttpError, parseDhanPacket, parseOptionChain, segmentFromCode } from "../server/live-dhan";
import { resolveProviderMode } from "../server/market-provider";

describe("market signal engine", () => {
  it("creates a validated multi-factor demo signal with structured levels", () => {
    const snapshot = getMockMarketSnapshot("NIFTY 50");
    expect(snapshot.isDemo).toBe(true);
    expect(snapshot.signal.confidence).toBeGreaterThanOrEqual(65);
    expect(snapshot.signal.validated).toBe(true);
    expect(snapshot.signal.reasons.length).toBeGreaterThan(3);
    expect(snapshot.signal.scoreBreakdown["EMA 20/50"]).toBeDefined();
    expect(snapshot.optionChain).toHaveLength(7);
  });

  it("never emits an actionable signal when market data is stale", () => {
    const snapshot = getMockMarketSnapshot("BANK NIFTY");
    const result = scoreSignal({
      symbol: snapshot.symbol,
      price: snapshot.price,
      levels: snapshot.levels,
      indicators: snapshot.indicators,
      breadth: snapshot.breadth,
      marketStatus: "OPEN",
      timestamp: Date.now() - 16 * 60 * 1000,
    });
    expect(result.signal).toBe("WAIT");
    expect(result.validated).toBe(false);
    expect(result.validationMessages).toContain("Market data is stale");
  });

  it("requires the market to be open and the risk/reward floor to pass", () => {
    const snapshot = getMockMarketSnapshot("NIFTY 50");
    const result = validateSignal({
      marketStatus: "CLOSED",
      timestamp: Date.now(),
      price: snapshot.price,
      indicators: snapshot.indicators,
      riskReward: 1.1,
      contradictorySignals: [],
    });
    expect(result.validated).toBe(false);
    expect(result.messages).toContain("Market is closed");
    expect(result.messages).toContain("Risk/reward is below the minimum 1:1.5 threshold");
  });

  it("identifies call resistance, put support, and max pain from the option chain", () => {
    const snapshot = getMockMarketSnapshot("NIFTY 50");
    const highlights = getOptionHighlights(snapshot.optionChain);
    expect(highlights.callResistance).toBeGreaterThan(0);
    expect(highlights.putSupport).toBeGreaterThan(0);
    expect(highlights.maxPain).toBe(snapshot.optionChain[3].strike);
  });
});

describe("Dhan live-data adapters", () => {
  it("keeps an explicit LIVE request in LIVE mode even when credentials are absent", () => {
    expect(resolveProviderMode("LIVE")).toBe("LIVE");
    expect(resolveProviderMode("MOCK")).toBe("MOCK");
  });

  it("classifies Dhan HTTP 451 as a subscription requirement rather than bad credentials", () => {
    const error = new DhanHttpError(451, "Data API subscription required", "DATA_API_SUBSCRIPTION_REQUIRED");
    expect(error.status).toBe(451);
    expect(error.code).toBe("DATA_API_SUBSCRIPTION_REQUIRED");
  });

  it("maps official exchange-segment codes", () => {
    expect(segmentFromCode(0)).toBe("IDX_I");
    expect(segmentFromCode(2)).toBe("NSE_FNO");
    expect(segmentFromCode(8)).toBe("BSE_FNO");
    expect(segmentFromCode(99)).toBe("UNKNOWN");
  });

  it("normalizes a verified Dhan quote packet from little-endian binary fields", () => {
    const packet = Buffer.alloc(50);
    packet.writeUInt8(4, 0);
    packet.writeUInt16LE(50, 1);
    packet.writeUInt8(0, 3);
    packet.writeInt32LE(1333, 4);
    packet.writeFloatLE(24032.5, 8);
    packet.writeInt32LE(1700000000, 14);
    packet.writeInt32LE(123456, 22);
    packet.writeFloatLE(23950, 34);
    packet.writeFloatLE(23900, 38);
    packet.writeFloatLE(24050, 42);
    packet.writeFloatLE(23880, 46);
    const tick = parseDhanPacket(packet);
    expect(tick).toMatchObject({ securityId: "1333", exchangeSegment: "IDX_I", ltp: 24032.5, volume: 123456, open: 23950, close: 23900, high: 24050, low: 23880 });
    expect(tick?.timestamp).toBe(1700000000000);
  });

  it("aggregates supported one-minute candles into a three-minute history", () => {
    const candles = [1, 2, 3, 4].map((close, index) => ({ timestamp: index * 60_000, open: close, high: close + 1, low: close - 1, close, volume: 10, oi: index }));
    const aggregated = aggregateCandles(candles, 3);
    expect(aggregated).toHaveLength(2);
    expect(aggregated[0]).toMatchObject({ open: 1, high: 4, low: 0, close: 3, volume: 30, oi: 2 });
    expect(aggregated[1]).toMatchObject({ open: 4, close: 4, volume: 10 });
  });

  it("parses option-chain LTP, OI, change in OI, PCR, and ATM metadata", () => {
    const parsed = parseOptionChain({ data: { last_price: 24032.5, oc: {
      "24000": { ce: { last_price: 200, oi: 100000, previous_oi: 80000, volume: 1000, security_id: 11 }, pe: { last_price: 150, oi: 150000, previous_oi: 100000, volume: 1200, security_id: 12 } },
      "24050": { ce: { last_price: 170, oi: 300000, previous_oi: 280000, volume: 1500, security_id: 13 }, pe: { last_price: 180, oi: 120000, previous_oi: 100000, volume: 1400, security_id: 14 } },
    } }, status: "success" });
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0].ceChangeOi).toBeCloseTo(0.2);
    expect(parsed.rows[1].ceOi).toBeCloseTo(3);
    expect(parsed.pcr).toBeGreaterThan(0);
    expect(parsed.metadata.atmStrike).toBe(24050);
    expect(parsed.highlights.callResistance).toBe(24050);
  });
});
