# AI Market Analyzer

A mobile-first Indian market analysis dashboard built with Expo, React Native, TypeScript, NativeWind, Express, tRPC, Drizzle, and MySQL.

The app defaults to Yahoo Finance delayed market data for NIFTY 50 and BANK NIFTY. Dhan LIVE remains an optional provider when the account has Dhan Data API access enabled. The dashboard never fabricates prices when a provider is unavailable.

## Features

- Yahoo Finance delayed market snapshots and 5-minute candles
- Optional Dhan LIVE provider integration
- Technical levels, indicators, breadth, chart, option-chain and signal views
- Animated loading skeletons and provider-aware retry errors
- Exact market-data freshness timestamp in IST
- Market holiday and session gating
- Signal transition notifications and Expo push-token registration
- Expo Android/iOS app with an Express/tRPC backend

## Requirements

- Node.js 20+
- pnpm 9+
- Expo SDK 54
- A MySQL-compatible database for authenticated server features

## Local development

```bash
pnpm install
pnpm dev
```

The Expo web preview runs on port 8081 and the API server runs on port 3000. Do not commit `.env` files or credentials. Configure the required server and Expo public variables through your local environment or deployment secret manager.

Useful commands:

```bash
pnpm check       # TypeScript
pnpm lint        # Expo lint
pnpm test        # Vitest suite
pnpm build       # Bundle the server
```

## Android development

```bash
npx expo run:android
```

For a standalone Android build, use an Android SDK/NDK toolchain or an Expo EAS build profile. Configure `EXPO_PUBLIC_API_BASE_URL` to point to a reachable deployed API server; a local sandbox URL is not a permanent production backend.

## Data providers

Yahoo Finance is the default user-facing provider and is delayed. Dhan LIVE is a separate option and requires valid server-side Dhan credentials plus Data API subscription access. Never place provider secrets in the mobile bundle.

## Safety

This project provides informational market analysis only. It does not place orders or provide guaranteed returns. Users should independently verify data and manage risk.

## License

MIT. See [LICENSE](LICENSE).
