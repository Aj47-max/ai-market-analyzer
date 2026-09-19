import { notifySignalSubscribers, type SignalNotificationEvent } from "./notifications";
import type { MarketSnapshot } from "../shared/market";

function indiaDateKey(timestamp: number) {
  const parts = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(timestamp));
  const get = (type: "year" | "month" | "day") => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function detectLiveSignalEvents(previous: MarketSnapshot | undefined, current: MarketSnapshot): SignalNotificationEvent[] {
  if (current.isDemo || current.marketStatus !== "OPEN" || !previous || previous.isDemo || previous.marketStatus !== "OPEN") return [];
  if (indiaDateKey(previous.timestamp) !== indiaDateKey(current.timestamp)) return [];

  const events: SignalNotificationEvent[] = [];
  if (previous.price < previous.levels.immediateResistance && current.price >= current.levels.immediateResistance) {
    events.push({
      alertType: "Breakout",
      symbol: current.symbol,
      title: `${current.symbol} breakout detected`,
      body: `Price crossed immediate resistance at ${current.levels.immediateResistance.toFixed(2)}. Current price: ${current.price.toFixed(2)}.`,
      timestamp: current.timestamp,
      data: { price: current.price, level: current.levels.immediateResistance },
    });
  }
  if (previous.price > previous.levels.immediateSupport && current.price <= current.levels.immediateSupport) {
    events.push({
      alertType: "Breakdown",
      symbol: current.symbol,
      title: `${current.symbol} breakdown detected`,
      body: `Price crossed immediate support at ${current.levels.immediateSupport.toFixed(2)}. Current price: ${current.price.toFixed(2)}.`,
      timestamp: current.timestamp,
      data: { price: current.price, level: current.levels.immediateSupport },
    });
  }
  if (previous.signal.signal !== "BUY_CALL" && current.signal.signal === "BUY_CALL") {
    events.push({
      alertType: "BUY signal",
      symbol: current.symbol,
      title: `${current.symbol} BUY CALL signal`,
      body: `Validated BUY CALL signal at ${current.price.toFixed(2)} with ${current.signal.confidence}% confidence.`,
      timestamp: current.timestamp,
      data: { price: current.price, confidence: current.signal.confidence, action: current.signal.signal },
    });
  }
  if (previous.signal.signal !== "BUY_PUT" && current.signal.signal === "BUY_PUT") {
    events.push({
      alertType: "SELL signal",
      symbol: current.symbol,
      title: `${current.symbol} SELL / BUY PUT signal`,
      body: `Validated SELL-side signal at ${current.price.toFixed(2)} with ${current.signal.confidence}% confidence.`,
      timestamp: current.timestamp,
      data: { price: current.price, confidence: current.signal.confidence, action: current.signal.signal },
    });
  }
  return events;
}

const previousLiveSnapshots = new Map<string, MarketSnapshot>();

export function publishLiveSignalEvents(current: MarketSnapshot) {
  const previous = previousLiveSnapshots.get(current.symbol);
  previousLiveSnapshots.set(current.symbol, current);
  const events = detectLiveSignalEvents(previous, current);
  for (const event of events) {
    void notifySignalSubscribers(event).catch((error) => {
      console.warn(`[Signal alerts] Failed to publish ${event.alertType} for ${event.symbol}:`, error);
    });
  }
  return events;
}

export function resetLiveSignalState() {
  previousLiveSnapshots.clear();
}
