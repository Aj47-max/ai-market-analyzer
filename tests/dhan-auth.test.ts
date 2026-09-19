import { describe, expect, it } from "vitest";
import { getDhanStatus } from "../server/live-dhan";

describe("Dhan authentication", () => {
  it.skipIf(process.env.RUN_DHAN_LIVE_TESTS !== "1")("validates the configured server-only credentials through /profile", async () => {
    expect(process.env.DHAN_CLIENT_ID).toBeTruthy();
    expect(process.env.DHAN_ACCESS_TOKEN).toBeTruthy();
    const status = await getDhanStatus();
    expect(["valid", "invalid"]).toContain(status.tokenValidity);
    expect(["available", "requires_subscription", "unavailable"]).toContain(status.dataValidity);
    expect(status.connected).toBe(status.dataValidity === "available" && status.tokenValidity === "valid");
    expect(status.clientId).toBe(process.env.DHAN_CLIENT_ID);
  }, 30_000);
});
