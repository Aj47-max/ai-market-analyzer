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
  const isCall = current.signal.signal === "BUY_CALL" && previous.signal.signal === "BUY_CALL";
  const isPut = current.signal.signal === "BUY_PUT" && previous.signal.signal === "BUY_PUT";
  const crossedDown = (level: number) => previous.price > level && current.price <= level;
  const crossedUp = (level: number) => previous.price < level && current.price >= level;
  const crossedStop = isCall ? crossedDown(current.signal.stopLoss) : isPut ? crossedUp(current.signal.stopLoss) : false;
  const crossedTarget1 = isCall ? crossedUp(current.signal.target1) : isPut ? crossedDown(current.signal.target1) : false;
  const crossedTarget2 = isCall ? crossedUp(current.signal.target2) : isPut ? crossedDown(current.signal.target2) : false;
  const addLevelEvent = (alertType: "Stop loss" | "Target 1" | "Target 2", level: number, label: string) => {
    events.push({
      alertType,
      symbol: current.symbol,
      title: `${current.symbol} ${label} reached`,
      body: `${label} crossed at ${level.toFixed(2)}. Current price: ${current.price.toFixed(2)}.`,
      timestamp: current.timestamp,
      data: { price: current.price, level, action: current.signal.signal },
    });
  };
  if (crossedStop) addLevelEvent("Stop loss", current.signal.stopLoss, "Stop loss");
  if (crossedTarget1) addLevelEvent("Target 1", current.signal.target1, "Target 1");
  if (crossedTarget2) addLevelEvent("Target 2", current.signal.target2, "Target 2");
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
