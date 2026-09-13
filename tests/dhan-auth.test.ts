import { describe, expect, it } from "vitest";
import { getDhanStatus } from "../server/live-dhan";

describe("Dhan authentication", () => {
  it("validates the configured server-only credentials through /profile", async () => {
    expect(process.env.DHAN_CLIENT_ID).toBeTruthy();
    expect(process.env.DHAN_ACCESS_TOKEN).toBeTruthy();
    const status = await getDhanStatus();
    expect(status.connected).toBe(true);
    expect(status.tokenValidity).toBe("valid");
    expect(status.dataValidity).toBe("available");
    expect(status.clientId).toBe(process.env.DHAN_CLIENT_ID);
  }, 30_000);
});
