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

- [ ] Supply and validate Dhan credentials when live market data is desired.
- [ ] Complete Dhan instrument-token mapping and production response normalization.
- [ ] Add production WebSocket streaming and server-side push notification delivery.
- [ ] Add a market-holiday calendar for precise Indian trading-day gating.
