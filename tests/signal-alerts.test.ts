import { describe, expect, it } from "vitest";
import { getMockMarketSnapshot } from "../shared/market";
import { detectLiveSignalEvents } from "../server/signal-alerts";

describe("live signal alert transitions", () => {
  it("emits breakout and BUY alerts when live state crosses into them", () => {
    const base = getMockMarketSnapshot("NIFTY 50");
    const previous = { ...base, isDemo: false, marketStatus: "OPEN" as const, timestamp: Date.now(), price: base.levels.immediateResistance - 10, signal: { ...base.signal, signal: "WAIT" as const } };
    const current = { ...previous, price: base.levels.immediateResistance + 10, signal: { ...base.signal, signal: "BUY_CALL" as const, validated: true } };
    const events = detectLiveSignalEvents(previous, current);
    expect(events.map((event) => event.alertType)).toEqual(["Breakout", "BUY signal"]);
  });

  it("emits a SELL-side alert only when the signal changes into BUY_PUT", () => {
    const base = getMockMarketSnapshot("BANK NIFTY");
    const previous = { ...base, isDemo: false, marketStatus: "OPEN" as const, timestamp: Date.now(), signal: { ...base.signal, signal: "WAIT" as const } };
    const current = { ...previous, signal: { ...base.signal, signal: "BUY_PUT" as const, validated: true } };
    expect(detectLiveSignalEvents(previous, current).map((event) => event.alertType)).toEqual(["SELL signal"]);
    expect(detectLiveSignalEvents(current, current)).toHaveLength(0);
  });

  it("does not emit on first snapshot, closed market, demo data, or a new trading date", () => {
    const base = getMockMarketSnapshot("NIFTY 50");
    const live = { ...base, isDemo: false, marketStatus: "OPEN" as const, timestamp: Date.now() };
    expect(detectLiveSignalEvents(undefined, live)).toHaveLength(0);
    expect(detectLiveSignalEvents(live, { ...live, marketStatus: "CLOSED" as const })).toHaveLength(0);
    expect(detectLiveSignalEvents(live, { ...live, isDemo: true })).toHaveLength(0);
    expect(detectLiveSignalEvents({ ...live, timestamp: live.timestamp - 86_400_000 }, live)).toHaveLength(0);
  });
});
