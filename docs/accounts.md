# Subscription accounts

## Business rules

The vendor creates a prepaid plan and assigns it to an existing customer. Multiple delivery slots share one product and unit. Use separate subscriptions for different products. The selected product comes from the vendor catalog. Tiffin is enabled at launch. Tests enable the other categories only inside a disposable database.

Each subscription captures its name, product, unit, price, per-slot rates, quantity, credits and policy. Editing the template affects future purchases. Existing imported balances stay under the original cutover rules. Migration 0008 never posts a historical charge or creates a second opening balance.

The two new records serve different purposes.

- `UnitEntry` stores signed consumption, grants, reservations, releases, expiry, carry and manual changes. Every confirmed consumption points to a single delivery and its scheduled occurrence. Units are exact to 0.001. Tiffin accepts whole meals.
- `Installment` stores a payment report in integer paise. A verified installment links to one existing `Payment`. Charges, receipts and refunds form the money ledger. Existing decimal INR columns receive exact conversions. Amounts returned in paise are decimal strings. For example, ₹1,500 is `"150000"`.

A purchase posts the plan charge once. A vendor assignment grants the agreed units by default. A configured minimum or approval requirement holds the grant and schedule until eligibility is met. A fully paid account qualifies automatically. Financial adjustments and refunds leave the consumption history unchanged. Cancellation releases reservations, expires unused units and posts deferred extras. For a cancellation concession post a negative money adjustment with the reason and record any actual refund separately.

Only scheduled occurrences reserve units, ordered by local date and slot. Confirmation consumes the recorded quantity scaled by credits per delivery. A failed or skipped delivery releases the reservation. OTP codes are shown only to the linked customer for today's deliveries. They rotate every five minutes and the immediately previous code is accepted. A confirmed receipt cannot consume again.

A limit of zero disables excess deliveries. An owner may authorize a single exception to a positive limit by supplying both approval flags and a reason. Extras use the captured per-unit rate or a policy override. Deferred extras are shown separately until renewal or cancellation, then charged once on the original account. When comparing the renewal quote with the new subscription's charges, include the original account's deferred bill.

Subscription expiry and the final consumption day are inclusive. Grace is for remaining units. The renewal quote assumes no further use. The default money adjustment uses the original agreed price divided by the original quantity, rounded to the nearest paise on the final amount. It is capped at the next purchase price. Carry and money adjustment are mutually exclusive. An early renewal begins after grace and settles remaining eligibility when the old term closes. A different product does not inherit units or money adjustments. Unclaimed benefits lapse after the configured renewal window, default 30 days after grace. No automatic cash payout occurs.

Use **Overview → Sync schedules & expiry** daily. This project has no background worker. The existing expiry notices and rolling schedule are available on demand. Consumption checks enforce the expiry even between syncs.

## Example

Create a plan with `POST /api/vendors/{tenantId}/plans`. Omit `includedUnits` for automatic calculation. The template estimate uses a Monday start. Assignment recalculates it from the actual start, inclusive duration, ISO weekdays and item credits. A fixed explicit allowance is also supported.

```json
{
  "name": "Monthly lunch and dinner",
  "cadence": "MONTHLY",
  "pricing": "PREPAID_UNITS",
  "billingFrequency": "ONE_TIME",
  "price": 3300,
  "validityDays": 30,
  "items": [
    {"slotName":"Lunch","quantity":1,"credits":1,"unitRate":55},
    {"slotName":"Dinner","quantity":1,"credits":1,"unitRate":55}
  ],
  "creditPolicy": {
    "approvePartial":true, "minimumPaise":150000,
    "extraLimit":5, "extraPricePaise":5500, "approveExtra":true,
    "billAtRenewal":false, "graceDays":10, "unused":"MONEY",
    "adjustmentDays":30, "allowPause":true, "extendPause":false,
    "requireOtp":false
  }
}
```

Assign it through `POST /subscriptions` with `customerId`, `planId` and `startDate`. Verify ₹1,500 and approve. The customer has 60 meals and ₹1,800 due. Further receipts of ₹1,000 and ₹800 clear the balance. Four unused meals after grace reduce the next ₹3,300 bill by ₹220. Other policies are `EXPIRE`, `FULL` or `LIMITED` with a positive `carryLimit`.

## API

Vendor paths use `/api/vendors/{tenantId}`. They require an active owner or manager session. Linked customers use `/api/customer/workspaces/{tenantId}` for the customer paths. Browser changes require the configured origin and session cookies. Reuse the original operation key on network retries. A concurrent conflict returns HTTP 409. Refresh before retrying a conflicting action.

| Method and path | Access | Body or result |
| --- | --- | --- |
| GET /accounts | Vendor | Product-level totals, active count and renewal count |
| GET /accounts/{id} | Both | Subscription ID, snapshot, dates, account balances, receipt statuses, reservations, unit history and renewal estimate |
| POST /accounts/{id}/payments | Both | Positive integer amountPaise, method, receipt reference, operationKey |
| POST /installments/{id}/verify | Vendor | successful boolean after checking actual receipt |
| POST /accounts/{id}/approve | Vendor | Check minimum and grant full allowance once |
| POST /occurrences/{id}/confirm | Vendor | operationKey, status DELIVERED or FAILED, optional quantity, otp, approveExtra, overrideLimit, reason |
| POST /payments/{id}/refunds | Vendor | Payment ID, amountPaise, operationKey, reason |
| POST /accounts/{id}/adjust | Vendor | kind MONEY or UNITS, signed amount in paise or units, operationKey, reason |
| POST /accounts/{id}/pause or /resume | Customer | operationKey |
| POST /subscriptions/{id}/skip | Both | Existing date and optional slot, subject to cutoff |
| POST /subscriptions/{id}/renew or /cancel | Vendor | Existing lifecycle DTOs |
| POST /subscriptions/sync-expired | Vendor | Extend schedule window and finalize expiry |

### Payment callback

Manual verification works without a gateway. The app records confirmed money movements. A vendor must verify settlement externally before confirming a receipt or refund. There is no hosted checkout or automated bank transfer in this build.

For an external adapter set a random `PAYMENT_WEBHOOK_SECRET` of at least 32 characters in backend/.env. The adapter must verify its provider's payment event before signing. Send a POST to `/api/payments/callback` with `x-timestamp` in Unix seconds and `x-signature` as lowercase hex HMAC-SHA256 over the timestamp, a literal period and the exact original JSON bytes. The five-minute window rejects stale callbacks. The body contains `tenantId`, `vendorUserId`, `installmentId`, `currency` (INR), `amountPaise`, uppercase `reference` and boolean `successful`. Callbacks require a matching vendor-created non-cash report and active vendor membership. Replays return the same result. Browser-reported payments require vendor review.

For multiple API instances set the same separate random `DELIVERY_OTP_SECRET` on all instances. An unset value uses a process-local random key.

## Verification

Run `npm run test:auth` for the existing regression suite and scenarios A–J. Run `npm run test:browser` for a production Next.js build and headless Chrome checks. These run against a disposable, socket-only database. [Swagger](http://localhost:3301/api/docs) provides interactive request schemas in development.


## Screenshots

The following captures use test customers in the disposable PostgreSQL database.

[Dashboard](screenshots/account-overview.png) · [Vendor ledger](screenshots/account-vendor.png) · [Verified installment](screenshots/account-payments.png) · [Customer account](screenshots/account-customer.png) · [Vendor mobile](screenshots/account-mobile.png) · [Customer mobile](screenshots/account-customer-mobile.png)

