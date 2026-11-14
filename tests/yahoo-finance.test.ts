import { describe, expect, it } from "vitest";
import { buildLevels, normalizeCandles } from "../server/yahoo-finance";
import { resolveProviderMode } from "../server/market-provider";
import { DEFAULT_SETTINGS } from "../shared/market";

describe("Yahoo Finance adapter", () => {
  it("normalizes valid chart arrays and drops incomplete candles", () => {
    const candles = normalizeCandles({
      timestamp: [1700000000, 1700000300, 1700000600],
      indicators: { quote: [{ open: [100, 101, null], high: [102, 103, 104], low: [99, 100, 102], close: [101, 102, 103], volume: [10, 11, 12] }] },
    });
    expect(candles).toHaveLength(2);
    expect(candles[0]).toMatchObject({ timestamp: 1700000000000, open: 100, close: 101, volume: 10 });
  });

  it("constructs finite support, resistance, and pivot levels", () => {
    const levels = buildLevels([
      { high: 110, low: 98, close: 105 },
      { high: 114, low: 101, close: 112 },
      { high: 118, low: 107, close: 115 },
    ]);
    expect(levels.strongSupport).toBe(98);
    expect(levels.strongResistance).toBe(118);
    expect(levels.pivot).toBeCloseTo((118 + 107 + 115) / 3);
    expect(levels.immediateResistance).toBeGreaterThan(levels.pivot);
  });

  it("keeps Yahoo separate from MOCK and Dhan LIVE modes", () => {
    expect(resolveProviderMode("YAHOO")).toBe("YAHOO");
    expect(resolveProviderMode("LIVE")).toBe("LIVE");
    expect(resolveProviderMode("MOCK")).toBe("MOCK");
  });

  it("defaults the mobile app to Yahoo delayed data", () => {
    expect(DEFAULT_SETTINGS.mode).toBe("YAHOO");
  });
});
