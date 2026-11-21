import type { LocalSettings } from "./market";

/** Convert technical provider failures into concise, actionable UI copy. */
export function getFriendlyDataError(error: unknown, mode: LocalSettings["mode"]) {
  const raw = error instanceof Error ? error.message.toLowerCase() : "";
  if (raw.includes("data_api_subscription_required") || raw.includes("subscription")) {
    return "Dhan Data API access is not enabled for this account. Enable the subscription in DhanHQ, or switch to Yahoo delayed data.";
  }
  if (raw.includes("timed out") || raw.includes("timeout")) {
    return `${mode === "YAHOO" ? "Yahoo Finance" : "Dhan"} took too long to respond. Check your connection and try again.`;
  }
  if (raw.includes("429") || raw.includes("rate limit")) {
    return `${mode === "YAHOO" ? "Yahoo Finance" : "The market-data provider"} is temporarily rate-limiting requests. Wait a moment and retry.`;
  }
  if (raw.includes("401") || raw.includes("403") || raw.includes("credentials")) {
    return "The selected provider rejected its server credentials. Check provider configuration or switch to Yahoo delayed data.";
  }
  return `${mode === "YAHOO" ? "Yahoo Finance" : "Dhan live data"} is temporarily unavailable. Please try again in a moment.`;
}
