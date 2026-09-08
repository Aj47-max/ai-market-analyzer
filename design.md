# AI Market Analyzer — Mobile Interface Design

## Product direction

AI Market Analyzer is a portrait-first, one-handed Indian-index decision-support tool. The interface uses a dark graphite trading-terminal surface, cyan analytical accents, green bullish states, red bearish states, and amber risk warnings. It prioritizes readable numbers, short cards, clear status labels, and explicit DEMO DATA labeling whenever the app is not connected to a live provider.

The supported managed mobile scaffold uses Expo/React Native with TypeScript rather than native Kotlin/Jetpack Compose. The Android package identity and portrait behavior remain configured in the project.

## Screen list

| Screen | Primary content and functionality |
|---|---|
| Home | Market Pulse for NIFTY 50 or BANK NIFTY, market status, price/change, technical levels, weighted signal card, market breadth, quick links, and safety disclosure. |
| Chart | Local metric selector for price, volume, VWAP, EMA 20, EMA 50, RSI, and MACD, with a compact chart and indicator tiles. |
| Options | Option-chain table with CE/PE LTP, OI, change in OI, and highlight tiles for call resistance, put support, max pain, and highest OI. |
| Signals | Weighted factor scorecard, confidence band, validation state, signal rationale, and alert-coverage explanation. |
| Settings | Mock/Live provider mode, server-only Dhan credential explanation, risk per trade, maximum trades/day, minimum confidence, minimum risk/reward, notification toggle, and local alert chips. |

## Key user flows

1. The user opens Home, reviews the selected index, and sees its price, change, market status, and DEMO DATA or LIVE label.
2. The user taps the instrument selector and switches between NIFTY 50 and BANK NIFTY. The dashboard, chart, option chain, and signal content update to the selected symbol.
3. The user reviews Technical Levels and the AI Daily/Intraday Signal. The signal card exposes entry, stop loss, targets, confidence, risk/reward, factor-based reasons, and validation warnings.
4. The user taps Chart, selects a metric chip, and compares the local indicator series and indicator tiles without leaving the app.
5. The user taps Options and reviews the CE/PE rows and highlighted resistance, support, max pain, and OI levels.
6. The user taps Signals to inspect the full weighted scorecard and understand why a signal is actionable or WAIT.
7. The user taps Settings, changes mock/live mode or risk controls, toggles notifications, and enables alert categories. Dhan secrets are never entered into the mobile UI.

## Layout and interaction rules

The app uses one-handed portrait spacing with a top header, a large instrument selector, a dominant signal card, and stacked supporting cards. Primary actions use native Pressable feedback and accessible roles. The floating bottom navigation remains within thumb reach and reserves content space so cards do not sit beneath it. All screens use safe-area-aware containers and local deterministic data in development so every screen remains testable without credentials.

## Color choices

| Token | Color | Purpose |
|---|---|---|
| Deep graphite | `#081116` | Global background and status area |
| Slate surface | `#101C23` | Cards and elevated panels |
| Cyan signal | `#35D6E8` | Data highlights, active controls, and chart emphasis |
| Bullish green | `#42D58D` | Positive direction and confirmation states |
| Bearish red | `#FF6F78` | Negative direction and caution states |
| Amber | `#F5B942` | Thresholds, warnings, and risk disclosure |
| Soft white | `#F4F8FA` | Primary text |
| Steel mist | `#8DA4AE` | Supporting labels and metadata |
| Hairline | `#263A43` | Dividers and card outlines |

## Data trust and safety

The UI always displays: “Trading involves risk. AI signals are informational and are not guaranteed.” Signals are generated from structured backend/mock data through a multi-factor score using price action, support/resistance, VWAP, EMA 20/50, RSI, MACD, volume, open interest, put-call ratio, breadth, previous-day levels, and intraday trend. Signals change to WAIT when freshness, market status, indicator availability, price validity, risk/reward, or contradiction checks fail.
