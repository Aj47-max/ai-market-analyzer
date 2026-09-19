import { getEnabledPushTokensForAlert, disablePushToken } from "./db";
import { isMarketOpenInIndia, type AlertType, type MarketSymbol } from "../shared/market";

export type SignalNotificationEvent = {
  alertType: AlertType;
  symbol: MarketSymbol;
  title: string;
  body: string;
  timestamp?: number;
  data?: Record<string, string | number | boolean>;
};

type ExpoMessage = {
  to: string;
  sound: "default";
  title: string;
  body: string;
  data: Record<string, string | number | boolean>;
};

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

export function shouldDeliverSignalNotification(event: Pick<SignalNotificationEvent, "timestamp">, now = new Date()) {
  return isMarketOpenInIndia(new Date(event.timestamp ?? Date.now())) && isMarketOpenInIndia(now);
}

export async function notifySignalSubscribers(event: SignalNotificationEvent) {
  if (!shouldDeliverSignalNotification(event)) return { delivered: 0, disabled: 0, skipped: true };
  const subscribers = await getEnabledPushTokensForAlert(event.alertType);
  if (!subscribers.length) return { delivered: 0, disabled: 0, skipped: false };

  const messages: ExpoMessage[] = subscribers.map((subscriber) => ({
    to: subscriber.token,
    sound: "default",
    title: event.title,
    body: event.body,
    data: { alertType: event.alertType, symbol: event.symbol, ...(event.data ?? {}) },
  }));

  let delivered = 0;
  let disabled = 0;
  for (let index = 0; index < messages.length; index += 100) {
    const response = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify(messages.slice(index, index + 100)),
    });
    if (!response.ok) continue;
    const payload = await response.json() as { data?: Array<{ status?: string; details?: { error?: string } }> };
    for (const [offset, receipt] of (payload.data ?? []).entries()) {
      if (receipt.status === "ok") delivered += 1;
      if (receipt.details?.error === "DeviceNotRegistered") {
        const subscriber = subscribers[index + offset];
        if (subscriber) {
          await disablePushToken(subscriber.userId, subscriber.token);
          disabled += 1;
        }
      }
    }
  }
  return { delivered, disabled, skipped: false };
}
