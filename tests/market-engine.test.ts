import { describe, expect, it } from "vitest";
import {
  getMockMarketSnapshot,
  getOptionHighlights,
  scoreSignal,
  validateSignal,
} from "../shared/market";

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
