import { describe, expect, it } from "vitest";
import { getFriendlyDataError } from "../shared/market-errors";

describe("getFriendlyDataError", () => {
  it("gives Yahoo failures a clear retry instruction", () => {
    expect(getFriendlyDataError(new Error("upstream 503"), "YAHOO")).toBe(
      "Yahoo Finance is temporarily unavailable. Please try again in a moment.",
    );
  });

  it("explains that Dhan subscription access is required", () => {
    expect(getFriendlyDataError(new Error("DATA_API_SUBSCRIPTION_REQUIRED"), "LIVE")).toContain(
      "Dhan Data API access is not enabled",
    );
  });

  it("turns timeouts into connection guidance", () => {
    expect(getFriendlyDataError(new Error("request timed out"), "YAHOO")).toContain(
      "Check your connection and try again",
    );
  });

  it("handles provider rate limiting without exposing raw server text", () => {
    expect(getFriendlyDataError(new Error("429 rate limit"), "LIVE")).toContain(
      "temporarily rate-limiting requests",
    );
  });

  it("gives credential failures a configuration action", () => {
    expect(getFriendlyDataError(new Error("403 credentials rejected"), "LIVE")).toContain(
      "Check provider configuration",
    );
  });
});
