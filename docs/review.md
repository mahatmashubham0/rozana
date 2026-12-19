# Database review for V1.0

Compared with DailyServiceApp commit `03864c7632159ec36f20e009967b85e390b0443b`. This is a storage and isolation review. No Android data was imported and no business services were implemented.

## What changed and why

| Original workflow or earlier gap | Reviewed design |
| --- | --- |
| Firebase provider UID served as vendor owner and business key | A tenant has separate memberships and policies. CustomerLink is unique per tenant and login. A CRM customer need not have an account. |
| QR approval uses customerLinks and the invitation path maps a separate providerCustomerId | Preserve both pending joins and hashed invites. Require an active link to have a CRM customer. Reuse the existing link row on relinking. |
| FirestoreRepository uses a deterministic customer/day key and an offline queue | One item per subscription, service and slot. One occurrence per item and day. Delivery enforces one completion plus a tenant-wide retry key. A new payment also requires a retry key. |
| A charge could point to another customer's delivery | Composite keys bind customer, subscription, delivery, date and invoice. Delivery route stops are checked against the contract customer. |
| CustomerLedgerCalculator uses delivered quantity times rate, falling back to current customer rate, then subtracts receipts | Snapshot each rate, including in imported history. Use a signed account balance and show the positive or negative side as dues or credit. Never silently reprice missing history. Reconcile old zero rates, fractional quantities and the Android ₹0.01 tolerance during import. |
| Provider live ledger, customer monthly PDF, separate stored bills and legacy monthly subcollections | Preserve the live ledger and period statements as distinct projections. Treat historical bills, receipts and deliveries as supporting evidence of one net opening. Retain original exports separately for exact historic PDFs, bill IDs and adjustments. |
| PaymentActivity accepts cash, UPI, transfer, cheque and other, including partial receipts and overpayment warnings | Payments can exist without allocations. Invoice allocations and refunds share a locked receipt limit. A method-specific external transaction ID adds protection when provided. Distinct manual cash keys cannot identify the same real-world payment. |
| Duplicate historical charging and uncertain prepaid usage | Separate historical rows cannot be allocated. Live periods start at cutover, honor prior coverage, and cannot overlap. Opening consumption plus live debits cannot exceed included units. Renewals get a new contract and allowance. |
| Vacation, extra quantity, complaints, delivery routes, recent notifications and reporting | Preserve history and source events. Existing extra-request approval alone must not create a charge. Exclude vacation and skipped slots during future scheduling. |
| Destructive customer deletion | Archive CRM records. Restrictive foreign keys and SQL guards protect financial history and delivery rates. No automatic cascade through operational history. |

## Model catalog

All vendor-owned rows carry tenantId. Dates are vendor-local calendar dates, event times are timezone-aware. Prices and amounts use numeric(16,2), quantities numeric(12,3), and IDs UUIDs. Examples are illustrative.

### Identity and onboarding

| Model | Purpose and relationships | Example |
| --- | --- | --- |
| User | Global login identity shared by accounts, staff and customer links | Asha manages a kitchen and buys water elsewhere |
| AuthAccount | Provider and unique subject for one user, with optional password hash | Google subject linked to Asha |
| PasswordResetToken | Expiring hashed token and usage time for a user | A one-time recovery link |
| Session | Revocable hashed session token for a user | Sign out one phone |
| UserDevice | Unique push token assigned to a user | Replace an expired device token |
| BusinessType | Catalog referenced by Tenant and Service | TIFFIN enabled first |
| Tenant | Vendor profile, primary type, timezone, currency, join code | Surat Kitchen operates in Asia/Kolkata |
| Membership | One staff role per vendor and user | Asha owns kitchen A and manages kitchen B |
| TenantPolicy | One configuration per vendor for cutoff, leave and extensions | Lunch closes two hours before service |
| Customer | Vendor CRM identity, address, vacation flag and live boundary | Walk-in customer Ravi starts June 13 |
| CustomerLink | Connects a login to a vendor-local customer after approval | Ravi has two independent vendors |
| Invite | Expiring token hash for linking an existing CRM record | Vendor shares a 48-hour invitation |
| OpeningBalance | One signed, net opening per customer | ₹500 due, or −₹200 credit |
| HistoricalPayment | Informational receipts linked to the opening | Previous ₹2,500 already reflected in dues |
| HistoricalDelivery | Archived service evidence linked to the opening | June 12 lunch remains visible and never bills again |

### Plans and scheduling

| Model | Purpose and relationships | Example |
| --- | --- | --- |
| Service | Vendor offering, business type, rate and unit increment | A meal, 0.5 L of milk or one jar |
| ServiceSlot | Vendor-local time shared by plan items, menus and contracts | Breakfast 08:00, lunch 12:30, dinner 19:00 |
| Plan | Reusable price, allowance and billing cadence | Monthly 30-meal pack |
| PlanItem | Plan's service, quantity, rate and slot | One standard lunch |
| Subscription | Customer contract with price and date snapshots, optional plan and predecessor | Renew the June pack as a separate July pack |
| OpeningUsage | One cutover snapshot per imported subscription | 30 total minus 12 consumed leaves 18 |
| SubscriptionItem | Contract terms for one service and slot | Negotiated dinner at ₹90 |
| Schedule | Weekdays of a subscription item | Monday through Saturday lunch |
| SubscriptionEvent | Idempotent dated pause, resume, skip, cancellation, renewal or extension | Skip only tomorrow's lunch occurrence |
| LeaveRequest | Subscription absence, optional slot, approval and awarded extension | Two days away add two days to expiry |
| Occurrence | One dated scheduled item and operational status | June 13 dinner skipped |
| QuantityRequest | Adjustment request linked to an occurrence | One pending request for three lunches instead of one |

### Delivery and communication

| Model | Purpose and relationships | Example |
| --- | --- | --- |
| Route | Vendor route optionally assigned to one membership | North route assigned to Meera |
| RouteStop | Customer position on a route | Ravi is stop 4 |
| Delivery | Actual quantity, rate snapshot, included units and optional staff/stop/proof | Two meals delivered, one included and one extra |
| Menu | Dated menu for a slot | Friday lunch |
| MenuItem | Dish belonging to a menu | Dal and rice |
| Attendance | One confirmation per scheduled occurrence | QR scan at the mess |
| Ticket | Complaint tied to a customer | Late dinner, now in progress |
| TicketMessage | Authored follow-up with optional attachment | Manager shares a replacement update |
| Notification | Per-recipient tenant event and read time | One alert per approved request |
| AuditLog | Protected event with actor and entity reference | Record a vendor policy change |

### Finance

| Model | Purpose and relationships | Example |
| --- | --- | --- |
| Invoice | Customer period statement with status, due date and optional PDF URL | July invoice due August 1 |
| Charge | Signed ledger entry and optional invoice line for delivery, plan, extra or discount | ₹3,000 July pack, plus ₹100 extra |
| Payment | Customer receipt independent of invoice | ₹4,000 UPI receipt |
| PaymentAllocation | Applies part of one payment to one invoice for the same customer | Apply ₹1,500 now |
| Refund | Money returned against the unused part of a payment | Refund ₹200 of unallocated credit |
| Expense | Vendor operating cost | Kitchen gas refill |
| SaasPlan | Software plan with features and price | Starter plan |
| TenantSubscription | Vendor's own SaaS entitlement | 14-day trial |
| SaasInvoice | Platform invoice for that entitlement | Monthly software fee |
| SaasPayment | Platform receipt linked to its invoice | Gateway confirmation of the software fee |

## Isolation and authorization boundary

Every tenant table and Tenant itself uses ENABLE and FORCE ROW LEVEL SECURITY. Transaction-local `app.user_id` and `app.tenant_id` must come from verified server context. Neither setting is proof of identity. Never expose arbitrary SQL or tenant-setting access to clients. PostgreSQL superusers and BYPASSRLS roles bypass these policies. The migration account is unsuitable for API use.

- With suitable grants, active owners/managers operate within the selected vendor. Owner-only profile edits, read-only accounting scope, own membership lookup and linked customer reads are defined in migration 0003. Delivery staff get no operational access yet. Platform billing and audit data are read-only for managers and owners.
- Customers can see their own link, notifications and active-linked subscription/invoice rows. Keep private CRM notes, provider details and payment notes behind explicit projections. Global identities, sessions, devices and credentials require separate restricted privileges. No general application grants are installed.
- Future authorization must verify active users, business status, plan entitlements and allowed actions. Provide narrowly privileged provisioning for signup, membership changes, initial tenant discovery and vendor linking. Do not treat the platform-admin boolean as automatic access to tenant data.

## Review decisions and remaining limits

- The schema favors one membership role, one policy per business, a combined charge/invoice line and a calculated ledger. No parallel balance cache, generic permissions catalog, reporting warehouse, forecast tables, microservices or separate per-vendor databases. SaaS billing, staff and menu models are reserved for later workflows.
- Indexes start with tenant and common lookup columns for service-day queues, outstanding invoices, payments, customer history and notifications. User-first indexes support membership discovery. Nullable external keys must be populated during imports. Avoid scanning histories on every page. Measure query plans before adding rollups. The debit guard sums a single contract's deliveries, so use bounded prepaid contracts and evaluate larger account histories under load.
- Future commands must use transactions, stable keys on retries, and consistent lock ordering. Enforce local date limits, valid status transitions, enabled business types, unit increments, leave overlaps, meal cutoff and renewal chronology. Retain the Android 200-row batch limit and overpayment prompt at the service boundary if approved. No scheduler or payment processor runs here.
- Allocation rows are immutable and one per receipt/invoice pair. Refunds currently cover unallocated funds only. Decide reversal and credit-note policy before allowing corrections to settled invoices. Decide how to handle mixed-unit packages and reusable RO jar deposits before launching those services. The generic service catalog supports fractional milk quantities and whole water jars.
- Tests use empty PostgreSQL with fixture identities and restricted role queries. They do not certify authentication, production grants, concurrent workload performance, real Firebase data quality, external prediction services or end-to-end workflow parity.
