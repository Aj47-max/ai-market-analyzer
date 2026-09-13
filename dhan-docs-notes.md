# Verified DhanHQ API v2 Notes

Sources visited on 2026-09-08:

- https://dhanhq.co/docs/v2/
- https://dhanhq.co/docs/v2/authentication/

The official site states that this is the latest DhanHQ API version. Requests use resource-based REST-like URLs with JSON responses and require an `access-token` header. The introduction page documents the current rate-limit table: order APIs 10 per second, data APIs 5 per second, quote APIs 1 per second, and non-trading APIs 20 per second; daily limits are also documented.

The authentication page states that individual users can generate a 24-hour access token from Dhan Web or use the TOTP-based token endpoint. The token is user-specific and must remain server-side. The integration should treat client ID as server configuration, attach the access token to Dhan requests, and return sanitized connection status only.

Implementation implications: use official endpoint pages for exact URL, request body, headers, packet types, and response fields; do not guess security IDs or WebSocket packet formats. Add a server-side status probe with sanitized error output, server-side provider calls, rate-limit-aware caching, and a clear LIVE/DATA CONNECTION ERROR state rather than falling back to demo data when LIVE mode is selected.


Additional official pages visited:

- https://dhanhq.co/docs/v2/live-market-feed/
- https://dhanhq.co/docs/v2/option-chain/

The live-feed documentation specifies the WebSocket URL pattern `wss://api-feed.dhan.co?version=2&token=...&clientId=...&authType=2`. It supports persistent server connections, up to five connections per user with up to 5,000 instruments per connection, JSON subscription requests, and binary response messages. The sample subscription uses `RequestCode: 15`, `InstrumentCount`, and `InstrumentList` entries containing `ExchangeSegment` and `SecurityId`. Feed packets include an 8-byte response header and are little-endian binary; exact request/response codes and packet fields must be implemented from the documentation, not guessed.

The option-chain documentation exposes `POST /optionchain` for the full chain and `POST /optionchain/expirylist` for expiry lists. It returns real-time OI, Greeks, volume, LTP, best bid/ask, and IV across strikes. The page states a one-unique-request-every-three-seconds rate limit, so option-chain responses need a server-side cache and request coalescing.


Additional official pages visited:

- https://dhanhq.co/docs/v2/instruments/
- https://dhanhq.co/docs/v2/historical-data/

The instrument documentation provides the detailed master CSV at `https://images.dhan.co/api-data/api-scrip-master-detailed.csv`, the compact CSV at `https://images.dhan.co/api-data/api-scrip-master.csv`, and a segment-specific API at `https://api.dhan.co/v2/instrument/{exchangeSegment}`. The detailed fields include security ID, exchange, segment, underlying security ID/symbol, expiry date, strike price, option type, expiry flag, and lot size. The server should download/cache the detailed master and resolve NIFTY index and option contracts by current fields, never random hard-coded IDs.

The historical-data documentation exposes `POST /charts/historical` for daily OHLC and `POST /charts/intraday` for minute candles. The documented request uses `securityId`, `exchangeSegment`, `instrument`, and date or interval parameters. The available minute candle sizes shown are 1, 5, 15, 25, and 60 minutes; the user-requested 3-minute timeframe will require server-side aggregation from 1-minute candles rather than an unsupported guessed interval. The historical data includes OHLC, volume, and optionally OI, which is suitable for maintaining candle history and calculating indicators.


Additional official page visited:

- https://dhanhq.co/docs/v2/annexure/

The official annexure defines WebSocket request codes: 15 subscribe ticker, 16 unsubscribe ticker, 17 subscribe quote, 18 unsubscribe quote, 21 subscribe full packet, and 22 unsubscribe full packet. Response codes are 2 ticker, 4 quote, 8 full packet, and 50 feed disconnect. Exchange-segment enums include IDX_I = 0, NSE_EQ = 1, NSE_FNO = 2, BSE_EQ = 4, and BSE_FNO = 8. The live bridge should use RequestCode 17 for quote packets and parse the quote packet fields documented on the live-feed page.
