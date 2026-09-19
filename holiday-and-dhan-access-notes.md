# Calendar and Dhan Access Notes

## Verified sources

The official NSE holiday page confirms the 2026 trading-holiday calendar and specifically notes that **November 8, 2026** is a trading holiday for Diwali Laxmi Pujan, with Muhurat Trading timings to be announced separately. The NSE page is protected by a CAPTCHA in the browser, so the implementation should treat the bundled calendar as a versioned snapshot and retain a source URL for future refreshes.

Source: https://www.nseindia.com/resources/exchange-communication-holidays

The official Dhan support article states that users should log in to Dhan Web and navigate to **Profile > DhanHQ Trading APIs**, then select the **Data APIs** tab and complete the subscription process. It lists the Data API subscription as ₹499 plus applicable taxes per month, auto-debited from the trading ledger every 30 days. This is an account-level action and must not be simulated or purchased by the app.

Source: https://dhan.co/support/platforms/dhanhq-api/how-to-access-dhan-api/

## Implementation implications

The holiday engine should use Asia/Kolkata timezone, exclude weekends, recognize listed NSE holidays, and support an explicit Muhurat override because the special session timing may be announced separately. The Dhan integration should distinguish valid profile credentials from missing Data API entitlement and surface the latter as a clear setup state without falling back to DEMO data in LIVE mode.
