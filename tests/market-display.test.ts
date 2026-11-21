import { describe, expect, it } from "vitest";
import { formatMarketTimestamp } from "../shared/market-display";

describe("formatMarketTimestamp", () => {
  it("formats the snapshot time with seconds and IST", () => {
    expect(formatMarketTimestamp(Date.parse("2026-11-21T04:34:56.000Z"))).toBe("21 Nov · 10:04:56 IST");
  });

  it("returns a safe fallback for invalid timestamps", () => {
    expect(formatMarketTimestamp(Number.NaN)).toBe("Time unavailable");
  });
});
