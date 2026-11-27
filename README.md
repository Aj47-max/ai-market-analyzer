# AI Market Analyzer

[![Expo](https://img.shields.io/badge/Expo%20SDK-54-000020?logo=expo&logoColor=white)](https://expo.dev/)
[![React Native](https://img.shields.io/badge/React%20Native-0.81-61DAFB?logo=react&logoColor=11181C)](https://reactnative.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-22C55E.svg)](LICENSE)
[![GitHub release](https://img.shields.io/github/v/release/Aj47-max/ai-market-analyzer?display_name=tag&sort=semver)](https://github.com/Aj47-max/ai-market-analyzer/releases)

**A mobile-first Indian market analysis terminal for NIFTY 50 and BANK NIFTY.**

AI Market Analyzer combines delayed Yahoo Finance market data, optional Dhan LIVE connectivity, technical indicators, market-session awareness, signal transitions, and a clean Expo/React Native interface. It is designed to make market context easier to inspect on a phone without pretending that unavailable data is real.

> **Important:** This is an informational analysis tool, not a brokerage terminal. It does not place orders, promise returns, or replace independent research and risk management.

[Download the latest Android release](https://github.com/Aj47-max/ai-market-analyzer/releases/latest) · [Report a bug](https://github.com/Aj47-max/ai-market-analyzer/issues/new) · [Request a feature](https://github.com/Aj47-max/ai-market-analyzer/issues/new)

## Why this project

Market dashboards often blur the line between live, delayed, cached, and unavailable data. AI Market Analyzer keeps those states explicit:

- **Yahoo Finance is the default provider** and is clearly labeled as delayed.
- **Dhan LIVE is optional** and only works when valid server-side credentials and Data API access are available.
- **Unavailable data stays unavailable**—the app does not fill gaps with fabricated prices.
- **Signals are informational** and are gated by market-session and provider state.

## Highlights

| Area | What is included |
| --- | --- |
| Market overview | NIFTY 50 and BANK NIFTY snapshots, direction, levels, breadth, and freshness timestamp |
| Charting | Delayed 5-minute candles normalized into the shared market engine |
| Technical analysis | Indicators, support/resistance context, weighted signal scoring, and validation gates |
| Options context | Option-chain data and signal views when the selected provider supplies it |
| Provider model | Yahoo Finance delayed mode plus a separate Dhan LIVE mode |
| Reliability | Animated loading state, provider-aware errors, retry guidance, and no fake-price fallback |
| Market calendar | NSE session/holiday gating including the versioned holiday calendar and Muhurat handling |
| Notifications | Signal-transition events, Expo push-token registration, preferences, and delivery history scaffolding |
| Mobile experience | Expo Router, NativeWind, dark trading interface, Android and iOS support |

## Screens and flow

The mobile app is organized around a compact market-terminal workflow:

1. **Home** — current index snapshot, signal state, key levels, freshness, and provider status.
2. **Chart** — normalized candles and technical context.
3. **Options** — option-chain context when available from the selected provider.
4. **Signals** — weighted signal output with explicit validation and safety context.
5. **Settings** — provider selection, notification preferences, and recent delivery results.

## Architecture

```mermaid
flowchart LR
    A[Expo / React Native app] -->|tRPC queries and mutations| B[Express API]
    B --> C[Market provider layer]
    C --> D[Yahoo Finance delayed]
    C --> E[Dhan LIVE]
    B --> F[Market engine]
    F --> G[Indicators and signal gates]
    G --> H[Signal transition alerts]
    H --> I[Expo notification delivery]
    B --> J[(MySQL-compatible database)]
```

The repository keeps shared market types, display formatting, provider errors, and signal logic in reusable TypeScript modules. Provider secrets stay on the server and are never intended for the mobile bundle.

## Tech stack

- **Mobile:** Expo SDK 54, React Native 0.81, Expo Router, React 19
- **UI:** NativeWind, Tailwind CSS, React Native Safe Area Context, Expo Vector Icons
- **API:** Node.js, Express, tRPC, TypeScript
- **Data:** Yahoo Finance delayed endpoints, optional Dhan Data API, Drizzle ORM, MySQL-compatible database
- **Quality:** TypeScript, ESLint/Expo lint, Vitest

## Quick start

### Prerequisites

- Node.js 20 or newer
- pnpm 9 or newer
- A MySQL-compatible database for authenticated/server-backed features
- Android Studio and an Android SDK for native Android runs
- Xcode for native iOS runs on macOS

### Install and run

```bash
git clone https://github.com/Aj47-max/ai-market-analyzer.git
cd ai-market-analyzer
pnpm install
pnpm dev
```

The development command starts:

- Expo/Metro web preview on port `8081`
- Express/tRPC API server on port `3000`

Use the Expo CLI to open a native target:

```bash
pnpm android
pnpm ios
```

For a native Android build from the local toolchain:

```bash
npx expo run:android
```

### Environment configuration

Create a local `.env` file only when your deployment requires environment-specific values. Never commit it. The project ignores `.env` and `.env.*` files by default.

Common variables used by the app include:

```bash
# Mobile-to-API routing
EXPO_PUBLIC_API_BASE_URL=http://localhost:3000

# Server/database configuration
DATABASE_URL=your_mysql_connection_string
JWT_SECRET=use_a_long_random_local_secret

# Optional Dhan LIVE server-side access
DHAN_CLIENT_ID=your_dhan_client_id
DHAN_ACCESS_TOKEN=your_dhan_access_token
DHAN_API_BASE_URL=https://api.dhan.co
```

Use a reachable deployed API URL when installing the standalone Android APK. A local sandbox or `localhost` URL is not a permanent production backend for a phone.

## Data-provider behavior

### Yahoo Finance delayed mode

Yahoo Finance is the default user-facing provider for NIFTY 50 and BANK NIFTY. The UI labels this data as delayed and shows the exact last-update time in IST. Yahoo mode intentionally avoids presenting option-chain-dependent signals as confirmed when the required confirmation data is unavailable.

### Dhan LIVE mode

Dhan LIVE is a separate provider path. It requires:

1. Valid Dhan credentials configured on the server.
2. An account with Dhan Data API access enabled.
3. Correct instrument mapping and a reachable server deployment.

Dhan credentials must never be placed in Expo public variables or shipped inside the mobile app.

## Validation and tests

Run the full local quality gate before opening a pull request:

```bash
pnpm check       # TypeScript, no emit
pnpm lint        # Expo ESLint configuration
pnpm test        # Vitest suite
pnpm build       # Server bundle
```

The test suite covers market-engine behavior, provider-aware errors, exact freshness formatting, Yahoo normalization, holiday/session notifications, signal transitions, and notification delivery logic. Provider-auth tests that require external credentials are skipped when those credentials are not available locally.

## Android release

The latest prebuilt Android APK is published on the [GitHub Releases page](https://github.com/Aj47-max/ai-market-analyzer/releases/latest).

- Package: `com.aimarket.analyzer`
- Minimum Android SDK: 24
- Architectures: ARM64 (`arm64-v8a`) and ARMv7 (`armeabi-v7a`)
- Permission requested: notifications, for users who enable alerts

To install the APK, download it from the release page, allow installation from the browser/file manager when Android asks, and open the app. For production use, configure the API base URL against a deployed backend.

## Repository map

```text
app/                 Expo Router screens and mobile UI
components/          Reusable visual and interaction components
server/               Express, tRPC, provider adapters, notifications
shared/               Shared market types, display helpers, and errors
drizzle/              Database schema and migrations
tests/                Vitest regression and integration-oriented tests
app.config.ts        Expo identity, Android package, and build settings
```

## Contributing

Contributions are welcome. Please keep market-data behavior explicit and testable.

1. Fork the repository and create a focused branch.
2. Make the smallest coherent change.
3. Add or update tests for behavior changes.
4. Run `pnpm check`, `pnpm lint`, and `pnpm test`.
5. Open a pull request describing the user impact, provider assumptions, and any environment requirements.

Please do not commit API keys, access tokens, database credentials, `.env` files, generated secrets, or private user data. Use the issue templates/issue tracker for reproducible bugs and feature proposals.

## Security and responsible use

If you discover a security issue, do not publish credentials or exploit details in a public issue. Remove sensitive data from logs and contact the repository owner privately through GitHub first.

Market data can be delayed, incomplete, stale, or temporarily unavailable. Treat every output as an analytical aid, verify important information through an appropriate official source, and make financial decisions only after considering your own risk tolerance.

## License

This project is released under the [MIT License](LICENSE).
