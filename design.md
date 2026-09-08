# AI Market Analyzer — Mobile Interface Design

## Product direction

AI Market Analyzer is a portrait-first market snapshot for traders who need a fast read on index direction, levels, and an actionable AI signal. The experience is intentionally compact and high-contrast: a dark graphite canvas, electric cyan data accents, and a green bullish state that is legible at a glance.

The requested native Kotlin/Jetpack Compose stack is not available in the managed mobile scaffold; this project therefore uses the supported Expo/React Native implementation while keeping the requested Android package identity in configuration where possible.

## Screen list

| Screen | Primary content and functionality |
|---|---|
| Market dashboard | App header, live-status indicator, selected instrument, price, change, bullish/bearish state, support and resistance levels, AI signal card, risk levels, and compact market breadth tiles. |
| Instrument picker sheet | Searchable/segmented list for NIFTY 50, BANK NIFTY, and SENSEX. Selecting an instrument updates the dashboard snapshot. |
| Watchlist tab | Saved instruments with current price, daily change, and direction. Tapping a row returns to the dashboard for that instrument. |
| Alerts tab | Simple alert summary with the active signal threshold and a call to configure a level alert. |

## Key user flows

1. User opens the dashboard and immediately sees the NIFTY 50 snapshot, including price, direction, support/resistance, and the AI signal.
2. User taps the instrument selector, chooses another index, and the dashboard updates to that instrument’s locally stored snapshot.
3. User taps the refresh control, receives press feedback, and sees the last-updated label advance.
4. User switches between Overview, Watchlist, and Alerts using the bottom tab bar. The secondary tabs are intentionally lightweight so the primary market read remains the focus.

## Layout and interaction rules

The app uses one-handed portrait spacing with a top header, a large instrument selector, a single dominant signal card, and stacked supporting cards. Primary actions use rounded pressable controls with subtle scale/opacity feedback. The bottom tab bar remains minimal and high contrast. All screens use safe-area-aware containers.

## Color choices

| Token | Color | Purpose |
|---|---|---|
| Deep graphite | `#0B1115` | Global background and status area |
| Slate surface | `#121C22` | Cards and elevated panels |
| Cyan signal | `#32D6E8` | Data highlights, active controls, chart line |
| Bullish green | `#35D07F` | Positive direction and confirmation states |
| Amber | `#F5B942` | Thresholds, watch states, and secondary emphasis |
| Soft white | `#F4F8FA` | Primary text |
| Steel mist | `#8FA5AF` | Supporting labels and metadata |
| Hairline | `#23333B` | Dividers and card outlines |

## Content model

Each market snapshot contains `symbol`, `name`, `price`, `change`, `changePercent`, `direction`, `support[]`, `resistance[]`, `signal`, `stopLoss`, `targetOne`, `targetTwo`, and `updatedAt`. The first release uses deterministic local snapshots so the UI can be validated without pretending to have a live market feed.
