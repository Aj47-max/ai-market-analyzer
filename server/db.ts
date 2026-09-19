import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertPushToken, InsertUser, pushTokens, users } from "../drizzle/schema";
import { normalizeNotificationPreferences, type AlertType, type NotificationPreferences } from "../shared/market";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function upsertPushToken(input: {
  userId: number;
  token: string;
  platform: "ios" | "android" | "web";
  preferences?: Partial<NotificationPreferences> | null;
}) {
  const db = await getDb();
  if (!db) return;
  const alertTypes = JSON.stringify(normalizeNotificationPreferences(input.preferences));
  const values: InsertPushToken = { userId: input.userId, token: input.token, platform: input.platform, alertTypes, enabled: 1, lastSeenAt: new Date() };
  await db.insert(pushTokens).values(values).onDuplicateKeyUpdate({ set: { userId: input.userId, platform: input.platform, alertTypes, enabled: 1, lastSeenAt: new Date() } });
}

export async function setPushTokenPreferences(userId: number, token: string, preferences: Partial<NotificationPreferences>) {
  const db = await getDb();
  if (!db) return;
  await db.update(pushTokens).set({ alertTypes: JSON.stringify(normalizeNotificationPreferences(preferences)), enabled: 1, lastSeenAt: new Date() }).where(and(eq(pushTokens.userId, userId), eq(pushTokens.token, token)));
}

export async function disablePushToken(userId: number, token: string) {
  const db = await getDb();
  if (!db) return;
  await db.update(pushTokens).set({ enabled: 0, lastSeenAt: new Date() }).where(and(eq(pushTokens.userId, userId), eq(pushTokens.token, token)));
}

export async function getEnabledPushTokensForAlert(alertType: AlertType) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select().from(pushTokens).where(eq(pushTokens.enabled, 1));
  return rows.filter((row) => {
    try {
      return normalizeNotificationPreferences(JSON.parse(row.alertTypes) as Partial<NotificationPreferences>)[alertType];
    } catch {
      return false;
    }
  });
}
