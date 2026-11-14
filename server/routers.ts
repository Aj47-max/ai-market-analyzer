import { COOKIE_NAME } from "../shared/const.js";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { z } from "zod";
import { analyzeStructuredMarketData } from "./ai-analysis";
import { MarketDataProvider } from "./market-provider";
import { ALERT_TYPES, getMockMarketSnapshot, symbolFromInput } from "../shared/market";
import { disablePushToken, setPushTokenPreferences, upsertPushToken } from "./db";

const marketInput = z.object({
  symbol: z.enum(["NIFTY 50", "BANK NIFTY"]).default("NIFTY 50"),
  mode: z.enum(["MOCK", "LIVE", "YAHOO"]).optional(),
});

const notificationPreferencesInput = z.object(Object.fromEntries(ALERT_TYPES.map((alertType) => [alertType, z.boolean().optional()])) as Record<(typeof ALERT_TYPES)[number], z.ZodOptional<z.ZodBoolean>>);

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  notifications: router({
    registerToken: protectedProcedure.input(z.object({ token: z.string().min(1).max(512), platform: z.enum(["ios", "android", "web"]), preferences: notificationPreferencesInput.optional() })).mutation(({ ctx, input }) => upsertPushToken({ userId: ctx.user.id, token: input.token, platform: input.platform, preferences: input.preferences })),
    updatePreferences: protectedProcedure.input(z.object({ token: z.string().min(1).max(512), preferences: notificationPreferencesInput })).mutation(({ ctx, input }) => setPushTokenPreferences(ctx.user.id, input.token, input.preferences)),
    disableToken: protectedProcedure.input(z.object({ token: z.string().min(1).max(512) })).mutation(({ ctx, input }) => disablePushToken(ctx.user.id, input.token)),
  }),
  market: router({
    quote: publicProcedure.input(marketInput).query(({ input }) => new MarketDataProvider(input.mode).getQuote(input.symbol)),
    candles: publicProcedure.input(marketInput).query(({ input }) => new MarketDataProvider(input.mode).getHistoricalCandles(input.symbol)),
    optionChain: publicProcedure.input(marketInput).query(({ input }) => new MarketDataProvider(input.mode).getOptionChain(input.symbol)),
    depth: publicProcedure.input(marketInput).query(({ input }) => new MarketDataProvider(input.mode).getMarketDepth(input.symbol)),
    instruments: publicProcedure.input(z.object({ mode: z.enum(["MOCK", "LIVE", "YAHOO"]).optional() }).optional()).query(({ input }) => new MarketDataProvider(input?.mode).getInstruments()),
    analyze: publicProcedure.input(z.object({ snapshot: z.object({
      symbol: z.enum(["NIFTY 50", "BANK NIFTY"]),
      price: z.number(),
      marketStatus: z.enum(["OPEN", "CLOSED"]),
      timestamp: z.number(),
      levels: z.object({
        immediateSupport: z.number(), strongSupport: z.number(), immediateResistance: z.number(), strongResistance: z.number(), pivot: z.number(), previousDayHigh: z.number(), previousDayLow: z.number(), dayHigh: z.number(), dayLow: z.number(),
      }),
      indicators: z.object({
        vwap: z.number(), ema20: z.number(), ema50: z.number(), rsi: z.number(), macd: z.number(), volume: z.number(), openInterest: z.number(), changeInOpenInterest: z.number(), putCallRatio: z.number(), marketBreadthScore: z.number(),
      }),
      breadth: z.object({ advancing: z.number(), declining: z.number(), unchanged: z.number(), advanceDeclineRatio: z.number() }),
    }) })).query(({ input }) => analyzeStructuredMarketData(input.snapshot)),
    demoSnapshot: publicProcedure.input(z.object({ symbol: z.enum(["NIFTY 50", "BANK NIFTY"]).default("NIFTY 50") }).optional()).query(({ input }) => getMockMarketSnapshot(symbolFromInput(input?.symbol))),
  }),
});

export type AppRouter = typeof appRouter;
