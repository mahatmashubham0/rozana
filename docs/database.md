# Database proposal

The Next.js vendor and customer panels share one NestJS API and one PostgreSQL database. Prisma manages the relational model. This is a design for review before implementing business modules.

## Identity and tenant ownership

```mermaid
erDiagram
  User ||--o{ Membership : joins
  Tenant ||--o{ Membership : authorizes
  BusinessType ||--o{ Tenant : primary
  Tenant ||--o| TenantPolicy : configures
  Tenant ||--o{ Customer : manages
  User ||--o{ CustomerLink : requests
  Customer |o--o| CustomerLink : connects
  Customer ||--o| OpeningBalance : carries
  OpeningBalance ||--o{ HistoricalDelivery : archives
  Subscription ||--o{ SubscriptionEvent : records
  OpeningBalance ||--o{ HistoricalPayment : documents
  Customer ||--o{ Subscription : purchases
  Subscription ||--o| OpeningUsage : starts_with
  Subscription ||--o{ SubscriptionItem : includes
  SubscriptionItem ||--o{ Schedule : repeats
  SubscriptionItem ||--o{ Occurrence : schedules
  Occurrence ||--o| Delivery : fulfills
  Delivery |o--o| Charge : may_generate
  Invoice |o--o{ Charge : groups
  Invoice ||--o{ PaymentAllocation : receives
  Payment ||--o{ PaymentAllocation : allocates
```

A user is a login identity. A tenant is a vendor business. Membership assigns a staff role within one business. One user can manage multiple vendors. At registration the vendor selects the primary business type. Services also reference business types, allowing later additions without changing identity. Enable Tiffin first, then RO Water, then Milk. The catalog migration enables only Tiffin and leaves RO Water and Milk disabled.

A customer is a vendor-local CRM record and may exist without a login. CustomerLink represents a pending join request or a confirmed connection. One user may have a different CRM record at each vendor. A hashed Invite can connect an existing customer to a login with an expiry and claim status. Unlinking should leave operational and financial history intact.

Composite foreign keys include the tenant ID on tenant-owned relations. This prevents references between tenants. Future API authorization must also scope every read and write to the authorized membership or customer link. Migration 0003 adds forced PostgreSQL row-level security. Application guards await the auth phase.

## Existing customers and cutover

**Customer.liveFrom** is the first live service date in the vendor's timezone. Use a day boundary after all imported activity. Original subscription dates describe the contract and must never be used as a request to backfill charges.

| Input                                                | Where it belongs                                                           |
| ---------------------------------------------------- | -------------------------------------------------------------------------- |
| Stable customer ID from the old system               | Customer.externalKey                                                       |
| Net opening balance at the end of the previous day   | OpeningBalance.netAmount, once per customer                                |
| Pending dues                                         | Positive part of netAmount                                                 |
| Advance credit                                       | Absolute value of the negative part of netAmount                           |
| Previous receipts or a single previous payment total | HistoricalPayment rows with stable source keys, never both representations |
| Original start and end dates                         | Subscription.originalStart and originalEnd                                 |
| Last day already billed, even if still unpaid        | Subscription.billedThroughAtOpening                                        |
| End date after approved extensions                   | Subscription.effectiveEnd                                                  |
| Total and consumed meals at cutover                  | OpeningUsage.totalUnits and consumedUnits per subscription                 |
| Remaining meals at cutover                           | totalUnits minus consumedUnits                                             |

Opening balance is assumed to be **net of previous payments**. If the vendor provides a gross bill amount instead, reconcile gross charges less prior payments before accepting the net balance. Compare any supplied pending dues and remaining meals against the derived values. Reject mismatches for review. Never add pending dues as a second charge.

### Example

A contract runs 1–30 June. The vendor transfers it on 13 June with 30 meals, 12 consumed, ₹3,000 originally billed and ₹2,500 received. Preserve the dates, record 30 and 12, and show **18 meals left**. Import ₹500 as the opening debt and ₹2,500 as historical receipts. A new ₹200 payment brings debt to ₹300. The next included meal reduces the remaining count to 17 without a new charge. A payable extra meal can create a separate charge.

### Safeguards and remaining implementation work

- Prisma enforces unique tenant-local import keys, one opening position per customer, one usage snapshot per subscription, one delivery per occurrence and one charge per delivery. Historical receipts have no path to live payment allocations.
- The SQL migrations block inconsistent usage and dates preceding the customer's live boundary for charges, invoice periods and payments. The composite key binds this boundary to the customer. Plan charge periods cannot overlap within a subscription.
- The future importer must use a single transaction and deterministic source keys. Replaying identical input should return the same records. Conflicting replays need review. Never recreate historical deliveries as live occurrences or copy historical receipts into Payment.
- For prepaid or fixed plans already paid or billed across cutover, skip the covered cycle through billedThroughAtOpening. Generate the next plan charge at the next uncovered cycle boundary. Confirm the original covered-through date for any irregular contract before activating it. Never shift the old cycle start to liveFrom simply to pass a date check.
- Composite keys bind charges to a delivery on the same subscription and date. Database checks limit allocations and meal debits. Future services must choose the correct credit debit, settle invoices and validate effective schedules and policy transitions within a transaction. No business services are present.

## Scheduling and vendor policies

Plans are reusable offers. Subscriptions snapshot agreed pricing, included units and contractual dates. Each item identifies one service and slot with a quantity and rate. Weekly schedule rows describe delivery days independently from billing frequency. One occurrence per item and local date allows lunch and dinner on the same date. An occurrence can record attendance, quantity requests and a single delivery. Use decimal quantities for litres and require whole units for meals.

Each tenant has at most one policy. Require a policy before activation. Evaluate cutoffs in the tenant timezone.

| Setting     | Proposed behavior                                                                         |
| ----------- | ----------------------------------------------------------------------------------------- |
| DISABLED    | Customer self-service skipping is disabled                                                |
| BEFORE_SLOT | Close skipping leadMinutes before the scheduled service                                   |
| LOCAL_CLOCK | Close at clockMinute after midnight, daysBefore the service date                          |
| Leave       | Disabled, automatic or vendor approval, with optional minimum notice and maximum duration |
| Extension   | None, per approved leave day or per skipped slot, with an optional cap in days            |

For a 12:30 lunch and a 120-minute lead, the deadline is 10:30. A local clock value of 1200 and one day before means 20:00 the previous day. LeaveRequest can apply to the full subscription or one slot. Preserve the decision and extension awarded so policy edits do not silently change earlier approvals. Define how overlapping leave and single-slot skips count before implementing extensions.

## Accounting and other modules

- Charge is the invoice line and can exist before invoicing. An invoice groups charges. A payment may settle several invoices through PaymentAllocation, which requires the same tenant and customer on both sides. Unallocated payments still reduce the account balance.
- Derive the customer ledger from opening net amount plus signed new charges and refunds less live payments. Discounts are negative charges. Never add invoice totals or allocations again. Keep service value, invoiced amounts and receipts distinct.
- Menus and attendance use the same slots and occurrences as deliveries. Routes group stops under a staff assignment. Tickets group messages. Notifications use a unique event key per tenant and recipient.
- SaasPlan, TenantSubscription, SaasInvoice and SaasPayment are for vendors paying the platform. Customer subscriptions and payments are for services sold by vendors.
- Keep the API as one modular monolith. Detailed integrations, advanced reporting, job processing and marketplace tables can be reviewed when their workflows are defined.
