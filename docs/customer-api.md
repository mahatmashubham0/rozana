# Customer CRM and onboarding

Owners and managers work in **Customers** and **Join requests** in the vendor sidebar. They can add customers without creating logins. A registered customer can request connections to multiple businesses through the existing vendor code, QR or invitation link. A login is global. Each vendor owns its own customer profile, defaults, opening position and history.

## API

Start with the vendor ID returned by GET /api/auth/me. All paths below are relative to `/api/vendors/{tenantId}/customers`. The HttpOnly access cookie authenticates requests. Send the configured WEB_ORIGIN with writes, use JSON and use the Next.js proxy on the same origin. The authenticated account must have an active OWNER or MANAGER membership in that business. The server derives the actor from the session, checks membership and applies PostgreSQL RLS inside the transaction.

| Method | Relative path | Purpose |
| --- | --- | --- |
| GET | / | List with q, area, status, sort, page and limit |
| POST | / | Add a NEW customer or import one EXISTING customer |
| GET | /{id} | View profile, connection, opening position, imported usage and current balance, including archived profiles |
| PUT | /{id} | Replace contact details, status, default quantity and optional unit rate. Omitting optional fields clears them. |
| PATCH | /{id}/archive | Archive and disconnect the login. No ledger change. |
| PATCH | /{id}/restore | Restore the prior customer status. Reconnecting requires a new request and approval. |
| GET | /{id}/history | Set type to payments, subscriptions or deliveries. Includes paginated historical records. |
| GET | /requests | Pending connection requests and same-vendor profile matches |
| PATCH | /requests/{requestId}/approve | Send `{"customerId":"<uuid>"}` to link a confirmed match or `{"create":true}` to create a profile for an unmatched applicant |
| PATCH | /requests/{requestId}/reject | Reject the pending request. The customer can request again. |

List responses include items, page, limit and total. Page numbering starts at 1. Default limit is 10, maximum 50. Status options are ALL (excluding archived), ACTIVE, INACTIVE, VACATION and ARCHIVED. The area filter matches an exact area without regard to case. Search checks name, phone, email, address and area. Sorting supports NEWEST, OLDEST, NAME_ASC and NAME_DESC, with the ID as a stable tiebreaker.

Creation returns 201 and all other successful calls return 200. Expect 400 for invalid input, 401 for a missing session, 403 for forbidden access, 404 for an unavailable customer or already decided request, and 409 for a duplicate, ambiguous match or concurrent update. After a conflict, refresh and review the record before retrying. [Swagger UI](http://localhost:3301/api/docs) and [OpenAPI JSON](http://localhost:3301/api/docs-json) are available in development.

## Example import

```json
{
  "mode": "EXISTING",
  "externalKey": "kitchen-book-042",
  "name": "Meera Patel",
  "phone": "9876543210",
  "email": "meera@example.org",
  "area": "Adajan",
  "address": "14 Park Road, Surat",
  "status": "ACTIVE",
  "defaultQuantity": 1,
  "unitRate": 100,
  "opening": {
    "joinedOn": "2025-04-01",
    "start": "2025-04-01",
    "expiry": "2025-04-30",
    "totalUnits": 30,
    "consumedUnits": 15,
    "planAmount": 3000,
    "previousPayments": [
      { "amount": 2000, "paidOn": "2025-04-02", "reference": "RCPT-01" }
    ],
    "advance": 0,
    "priorBalance": 0
  }
}
```

The result contains the customer ID and an opening summary with 15 remaining units, ₹1,000 opening balance, ₹1,000 pending dues and ₹0 credit. The original expiry date is retained, even for an expired plan. Change mode to NEW and omit opening for a new customer. PUT uses the customer fields without mode, externalKey or opening.

The earliest joining date is 1900-01-01. Joining must precede or equal the original start. The plan must already have started by the vendor-local date, and expiry cannot precede the start. Tiffin uses whole units. PostgreSQL stores fractional quantities for future service types. Money is handled as decimal values, with up to two decimal places.

### How balances are protected

- A signed priorBalance represents older dues or credit **outside** the plan and listed payments. The additional advance also excludes all listed receipts. Enter a total payment once or enter individual payments. Use unique references when known. A dated historical receipt must fall between joining and the day before the vendor-local cutover. An unknown date may be omitted.
- Net opening equals priorBalance plus planAmount minus previous payments minus additional advance. A positive result is due and a negative result is credit. A new vendor can verify the calculation before saving. The API recomputes all derived amounts and rejects caller-supplied totals such as pendingDues or remainingUnits.
- Imports write one Customer, OpeningBalance, prepaid Subscription and OpeningUsage, plus optional HistoricalPayment entries and an audit event. The serializable transaction commits as one operation. The original expiry sets billedThroughAtOpening, so the existing database guard blocks billing that period again. No live charge, invoice, receipt, schedule, delivery or user account is created. Imported consumption is an aggregate and does not fabricate completed deliveries.
- Customer defaults affect future work. Editing, archiving and restoring leave the original plan, usage and net balance intact. Outstanding amounts still include archived debts. Archived customers are excluded from active dashboard counts.
- A vendor-local unique import key and normalized phone and email constraints include archived profiles. Use restore for a returning customer. Indian 10-digit numbers and the same number with 91 prefix match. Different vendors may use the same phone or email.
- Phone and email matches require vendor confirmation. Check identity before approving. Conflicting matches, linked profiles, archived profiles and duplicate approvals are blocked. An accepted relationship is scoped to one vendor. Rejected accounts can apply again. The existing general invitation route is /join/{vendorCode}.

## Code and verification

NestJS modules use controllers, dto folders and services. Each backend source folder has an index.ts. Configuration lives in backend/src/config and Prisma, tenant context and shared data access in backend/src/db. Customer and dashboard application queries use Prisma Client. The pre-existing PostgreSQL functions, transaction-local RLS settings, role check and account row lock are isolated in db. Migrations and grants remain in prisma.

Run `npm run test:auth` for schema, role and API tests or `npm run test:browser` to include headless Chrome. Both use disposable PostgreSQL. Development setup is in the [README](../README.md).

[Directory](screenshots/crm-directory.png) · [Mobile](screenshots/crm-mobile.png) · [Import](screenshots/crm-onboarding.png) · [Profile](screenshots/crm-profile.png) · [Requests](screenshots/crm-requests.png)
