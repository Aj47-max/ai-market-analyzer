import { describe, expect, it } from "vitest";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  INDIA_MARKET_HOLIDAYS_2026,
  isIndiaMarketHoliday,
  isMarketOpenInIndia,
  normalizeNotificationPreferences,
} from "../shared/market";
import { shouldDeliverSignalNotification } from "../server/notifications";

describe("India market calendar", () => {
  it("contains the versioned 2026 NSE equity holiday snapshot", () => {
    expect(INDIA_MARKET_HOLIDAYS_2026).toHaveLength(16);
    expect(INDIA_MARKET_HOLIDAYS_2026.find((holiday) => holiday.date === "2026-01-15")?.name).toContain("Elections");
    expect(INDIA_MARKET_HOLIDAYS_2026.find((holiday) => holiday.date === "2026-11-10")?.name).toBe("Diwali-Balipratipada");
  });

  it("closes the market on a listed holiday even during regular hours", () => {
    expect(isIndiaMarketHoliday(new Date("2026-01-26T05:00:00.000Z"))).toBe(true);
    expect(isMarketOpenInIndia(new Date("2026-01-26T05:00:00.000Z"))).toBe(false);
  });

  it("keeps weekends closed and regular weekday hours precise", () => {
    expect(isMarketOpenInIndia(new Date("2026-01-24T06:00:00.000Z"))).toBe(false);
    expect(isMarketOpenInIndia(new Date("2026-01-27T03:44:00.000Z"))).toBe(false);
    expect(isMarketOpenInIndia(new Date("2026-01-27T03:45:00.000Z"))).toBe(true);
    expect(isMarketOpenInIndia(new Date("2026-01-27T10:00:00.000Z"))).toBe(true);
    expect(isMarketOpenInIndia(new Date("2026-01-27T10:01:00.000Z"))).toBe(false);
  });

  it("supports an explicit Muhurat session without assuming announced timings", () => {
    const session = { date: "2026-11-08", startMinutes: 1080, endMinutes: 1140, name: "Test Muhurat session" };
    expect(isMarketOpenInIndia(new Date("2026-11-08T12:00:00.000Z"))).toBe(false);
    expect(isMarketOpenInIndia(new Date("2026-11-08T12:30:00.000Z"), session)).toBe(true);
    expect(isMarketOpenInIndia(new Date("2026-11-08T13:31:00.000Z"), session)).toBe(false);
  });
});

describe("notification preferences and delivery gates", () => {
  it("normalizes partial preferences without enabling unspecified alert types", () => {
    const preferences = normalizeNotificationPreferences({ Breakout: false, "BUY signal": true });
    expect(preferences.Breakout).toBe(false);
    expect(preferences["BUY signal"]).toBe(true);
    expect(preferences["Stop loss"]).toBe(DEFAULT_NOTIFICATION_PREFERENCES["Stop loss"]);
  });

  it("delivers only for live market timestamps during live market time", () => {
    const open = new Date("2026-01-27T05:00:00.000Z");
    const holiday = new Date("2026-01-26T05:00:00.000Z");
    expect(shouldDeliverSignalNotification({ timestamp: open.getTime() }, open)).toBe(true);
    expect(shouldDeliverSignalNotification({ timestamp: holiday.getTime() }, open)).toBe(false);
    expect(shouldDeliverSignalNotification({ timestamp: open.getTime() }, new Date("2026-01-27T12:00:00.000Z"))).toBe(false);
  });
});
