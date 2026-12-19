# Vendor dashboard and profile

Sign in as an owner or manager. Select an active business from the account menu when you have more than one. Open **Overview**, **Business profile**, **Invitations**, **Meal policies** or **Notifications** in the vendor sidebar. When developing locally, see [Swagger UI](http://localhost:3301/api/docs) or [OpenAPI JSON](http://localhost:3301/api/docs-json).

## Access and endpoints

Use the UUID from an active VENDOR entry in GET /api/auth/me. All routes below start with `/api/vendors/{tenantId}`. Requests carry the HttpOnly access cookie. Mutations require JSON and the configured web Origin. The verified session supplies the actor. The API checks membership for this specific vendor on every call, then operates within PostgreSQL row security using transaction-local actor and tenant IDs.

| Method | Path | Who can call it | Successful result |
| --- | --- | --- | --- |
| GET | dashboard | Owner, manager | Profile, role, local day, policy, dashboard metrics, activity, last seven days of revenue, invitation URL and personal inbox |
| GET | revenue?from=2026-06-01&to=2026-06-07 | Owner, manager | Inclusive from and to, plus series of day, revenue and payments. Monetary values are decimal strings. |
| PUT | profile | Owner | Saved tenant with the original vendor code. Login and membership stay unchanged. |
| PUT | settings | Owner | Updated policy. The business time zone is saved in the same transaction and returned in dashboard.tenant.timezone. |
| PATCH | notifications/read | Owner, manager | Send an empty JSON object. Returns count of previously unread notifications changed for the current user and business. |

Success is HTTP 200. Invalid data, unknown properties, invalid IDs or bad date ranges return 400. A missing or expired session returns 401. Insufficient permissions or a rejected write origin returns 403. Rate limits return 429. Send both ISO calendar dates or neither. The revenue range defaults to seven days through the business-local date and accepts up to 366 days from 1900 onward, excluding future dates.

## Dashboard fields

| Field | Interpretation |
| --- | --- |
| tenant, role, policy, today | Business identity, owner contact, logo, invitation code, currency, time zone, authenticated role, saved rules or defaults, local date |
| customers | Total unarchived CRM records. Inactive records have isActive false. Of the rest, onVacation separates vacation from active. Pending connections are separate. |
| todayStats | Scheduled includes scheduled, failed and delivered occurrences today. Completed means delivered status or a delivery record. The remaining ones are pending. Skips, leave and cancellations are excluded. Planned quantities are summed by Breakfast, Lunch and Dinner slot names, ignoring case and surrounding spaces. |
| finance | All-time revenue sums posted Charge amounts including negative discounts. Received sums gross Payment amounts including advances. Outstanding adds only positive per-customer balances of net opening amount plus charges and refunds less payments. Historical payments are already in the net opening amount. No invoice, delivery value or allocation is counted again. |
| chart | Seven days of revenue by service date and payments by receipt date. Filters affect the chart only. Missing dates carry zero. A table is available for periods with activity. |
| requests | Pending connection, leave and quantity requests plus active subscriptions expiring during the configured window, including today. Effective end takes precedence over original end. |
| activity | Up to six recent registration, profile, policy, CRM, connection, delivery or payment events. |
| notifications, unread | Latest 20 personal alerts and total unread count. A new pending join creates one notification for each active owner or manager. Reading alerts leaves requests pending. |
| inviteUrl | The configured WEB_ORIGIN followed by /join/ and the unique code assigned during registration. |

For example, a customer with ₹500 net opening dues, a ₹3,000 charge, a ₹1,000 receipt and a ₹200 refund owes ₹2,700. An advance from a different customer leaves this amount unchanged. The dashboard queries operational records without creating any.

## Profile replacement

```json
{
  "businessName": "Saffron Tiffin",
  "serviceType": "TIFFIN",
  "name": "Asha Shah",
  "email": "kitchen@example.org",
  "phone": "+919876543210",
  "address": "10 Park Road",
  "area": "Adajan",
  "city": "Surat",
  "gstNumber": "24ABCDE1234F1Z1",
  "upiId": "saffron@bank"
}
```

The name field is the owner name for this business. Omitting area, GST number, UPI ID or notes clears that optional field. Omitting logo retains the current image. Send null to remove it. The browser accepts PNG, JPEG and WebP files up to 2 MiB and resizes them locally. The API accepts a data URL up to 90,000 characters and one megapixel, verifies the image and stores a sanitized 192 × 192 WebP thumbnail. Business type remains TIFFIN.

## Settings replacement

```json
{
  "timezone": "Asia/Kolkata",
  "expiryNoticeDays": 7,
  "skipMode": "LOCAL_CLOCK",
  "clockMinute": 480,
  "daysBefore": 0,
  "dinnerCutoff": 900,
  "leavePolicy": "APPROVAL_REQUIRED",
  "leaveNoticeHours": 12,
  "maxLeaveDays": 7,
  "extensionRule": "PER_LEAVE_DAY",
  "extensionLimitDays": 14
}
```

- Time zones use IANA names. Expiry reminders cover 1–90 days. The example uses an 8 a.m. cutoff and a 3 p.m. dinner exception.
- DISABLED skips have no cutoff fields. BEFORE_SLOT requires leadMinutes from 0 to 10080. LOCAL_CLOCK requires clockMinute from 0 to 1439 and daysBefore from 0 to 7. Optional breakfastCutoff, lunchCutoff and dinnerCutoff use local minutes from midnight. They override the base deadline on the specified day, or the delivery day for BEFORE_SLOT.
- Leave supports DISABLED, AUTOMATIC and APPROVAL_REQUIRED. When enabled, leaveNoticeHours accepts 0–720 and maxLeaveDays accepts 1–365. Empty optional limits mean no limit.
- Extension options are NONE, PER_LEAVE_DAY and PER_SKIPPED_SLOT. A matching policy must be enabled for the latter two. An optional extensionLimitDays from 0 to 365 applies to enabled extensions.
- New workspaces default to a seven-day window, disabled skips, approval-required leave and no extensions. This phase saves rules. Scheduling and applying extensions belong to later modules.

## Invitations and screenshots

A customer opens the reusable link or scans the locally generated QR, then signs in or registers in the same tab. The customer reviews the prefilled code and explicitly requests a connection via POST /api/onboarding/connections. The code grants no tenant access. Review requests in [Customer CRM](customer-api.md). Expiring invitations for individual CRM records are outside this phase. To use the QR across devices, deploy the frontend at a reachable HTTPS origin and set backend WEB_ORIGIN to match it. Localhost refers to the scanning device.

The screenshots use a temporary browser-test workspace. Its link and code only exist in the disposable test database.

[Desktop](screenshots/vendor-dashboard.png) · [Mobile](screenshots/vendor-mobile.png) · [Profile](screenshots/vendor-profile.png) · [Settings](screenshots/vendor-settings.png) · [Invitation](screenshots/vendor-invitation.png)
