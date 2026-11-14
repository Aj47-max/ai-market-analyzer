# Project TODO

## Copied Project History

- [x] Preserve requested AI Market Analyzer branding and package metadata where supported by the managed Expo scaffold.
- [x] Generate and wire a unique AI Market Analyzer icon across app icon, splash, favicon, and Android foreground assets.
- [x] Build the NIFTY 50 dashboard with price, direction, support, resistance, AI signal, stop loss, and targets.
- [x] Add instrument picker interaction for NIFTY 50, BANK NIFTY, and SENSEX.
- [x] Add working Overview, Watchlist, and Alerts tabs.
- [x] Add refresh feedback and updated timestamp behavior.
- [x] Tune dark graphite, cyan, and bullish-green visual theme.
- [x] Run TypeScript, lint, and test checks.
- [x] Capture desktop and mobile-size preview screenshots for visual verification.
- [x] Save final checkpoint and deliver project version.
- [x] Reveal the daily market signal after the Indian market opens at 09:15 IST.
- [x] Show a pre-open waiting state before 09:15 IST and refresh the signal state across the day.
- [x] Finalize as a self-contained offline app without external market-data APIs.
- [x] Keep the daily signal as a local post-open snapshot with clear sample-data labeling.
- [x] Validate and checkpoint the no-API version.

## Independent Copy History

- [x] Treat this workspace as an independent copy; source-project tasks are not automatically continued.

## Attached Content Implementation

- [x] Inspect the attached pasted content and identify actionable requirements.
- [x] Translate the attached requirements into concrete changes for this independent copy.
- [x] Replace the starter screen with a production-oriented mobile-first trading terminal shell and bottom navigation for Home, Chart, Options, Signals, and Settings.
- [x] Add typed mock market data for NIFTY 50 and BANK NIFTY with DEMO DATA labeling, market status, technical levels, breadth, option-chain rows, and indicator series.
- [x] Add a multi-factor technical scoring engine using price action, levels, VWAP, EMA 20/50, RSI, MACD, volume, open interest, put-call ratio, breadth, previous-day levels, and intraday trend.
- [x] Add signal validation gates for market status, freshness, valid prices, required indicators, minimum risk/reward, and contradictory signals.
- [x] Add functional dashboard sections for Market Pulse, Technical Levels, Daily/Intraday Signal, Market Breadth, and safety disclosure.
- [x] Add Chart, Options, Signals, and Settings screens with working local interactions and readable trading-card layouts.
- [x] Add a server-side provider abstraction with mock mode and Dhan-shaped endpoints, keeping Dhan credentials server-only.
- [x] Add server-side AI-analysis JSON contract scaffolding that only accepts structured backend market data.
- [x] Add local alert configuration for breakout, breakdown, buy, sell, stop loss, and target events.
- [x] Validate the new implementation with TypeScript, linting, tests, and preview screenshots.
- [x] Review the final changes and document intentionally deferred live-Dhan and streaming work.

## Deferred Follow-up

- [x] Supply and validate Dhan credentials when live market data is desired (profile validation passes; Data API access still requires Dhan subscription).
- [x] Complete Dhan instrument-token mapping and production response normalization in the server adapter.
- [x] Add the Dhan WebSocket client, reconnect handling, normalized SSE bridge, and live polling hooks; push notifications remain deferred.
- [ ] Add a market-holiday calendar for precise Indian trading-day gating.


## Pasted Content 2 Implementation

- [x] Inspect pasted_content_2.txt and identify new actionable requirements.
- [x] Translate the new requirements into concrete changes for this independent copy.
- [x] Implement the applicable updates without undoing the completed market-analyzer architecture.
- [x] Run TypeScript, lint, tests, and preview validation for the updated copy.
- [x] Review the final diff and prepare the updated copy for checkpoint delivery.


## Live Dhan Scope

- [x] Add server-only Dhan profile status probing with sanitized connection, client ID, token validity, data validity, and error fields.
- [x] Replace guessed Dhan endpoints with verified v2 profile, option-chain, expiry-list, historical, intraday, instrument-master, and quote-feed paths.
- [x] Add instrument-master caching and symbol/expiry/option contract resolution without hard-coded random security IDs.
- [x] Add exact Dhan quote-packet binary parsing, reconnect handling, subscription management, normalized ticks, and backend streaming fan-out.
- [x] Add live historical candle fetching, 3-minute aggregation from supported 1-minute history, indicator-service hooks, and live option-chain parsing/cache.
- [x] Keep LIVE and DEMO modes strictly separated; surface connection errors instead of silently showing demo values in LIVE mode.
- [x] Add automated tests for authentication, packet normalization, reconnect behavior, mapping, option-chain parsing, indicators, stale data, and mode separation.
- [x] Do not add order placement or automated trading.

- [x] Handle Dhan HTTP 451 Data API subscription errors as a distinct LIVE-mode status with clear setup guidance; do not downgrade to demo values.


## Calendar and Push Notifications

- [x] Document the Dhan Data API access blocker and account-level enablement steps without attempting an unauthorized subscription purchase.
- [x] Add a typed India market-holiday calendar with trading-day checks and holiday-aware 09:15 IST signal gating.
- [x] Add local notification permission/settings handling for breakout, breakdown, BUY/SELL, stop loss, and target alerts.
- [x] Add server-side notification delivery scaffolding for live signal events after Dhan Data API access is enabled.
- [x] Connect live Dhan snapshot transitions to deduplicated breakout, breakdown, BUY, and SELL subscriber notifications.
- [x] Add direction-aware Stop loss, Target 1, and Target 2 transition notifications for CALL and PUT signals.
- [x] Store per-device notification delivery outcomes and expose recent history in Settings.
- [x] Add Yahoo Finance delayed chart data for NIFTY 50 and BANK NIFTY as a separate non-Dhan provider mode.
- [x] Make Yahoo Finance the default user-facing source and remove demo-price fallbacks from the mobile UI.
- [x] Add deterministic tests for holiday gating, weekends, market hours, notification preferences, and no-live-data behavior.
- [x] Validate the updated mobile flows, run all checks, and checkpoint the work.
