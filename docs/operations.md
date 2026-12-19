# Operations guide

These extensions use the existing tenant workspaces. Vendor endpoints require an active owner or manager session. Customer endpoints resolve the signed-in user's active CustomerLink. The tenant ID comes from the workspace path and is checked before any operation. Never set the tenant context from an unverified request body.

## Phase 7 · Deliveries

Migration 0009 adds a rate snapshot, a reason and a revision to Occurrence, a restoration movement to UnitEntry, route and stop retirement dates and a unique tenant operation key in AuditLog. Delivery records remain immutable. The account, dashboard and CRM use only the current revision for live counts.

Open **Deliveries**. Choose a local service date, meal, customer, area or route. The schedule is prepared on entry. Future stops are scheduled. Due unconfirmed stops are pending. Leave appears as skipped. The preparation count includes the day's planned quantities for the run. The remaining delivery count covers outstanding stops.

Select up to 20 pending stops for an atomic batch. For one delivery, enter the actual quantity, optional note and HTTPS proof link. Use a restricted link to your own proof storage. Confirmation for a past date requires an explicit acknowledgement. Future confirmation is blocked. Delivery requires an active subscription, eligible CRM customer, valid service window and any customer code required by the plan.

The dispatch workflow rejects negative prepaid balances. Additional approved portions come from the planned quantity. A vendor can still use the separate subscription account for explicitly configured overdrafts. Imported prepaid balances subtract prior use exactly once. A pay-per-delivery charge uses actual quantity and the scheduled rate.

Use **Reverse** with a reason to undo a confirmation on an unsettled subscription. An offset restores units and reverses any linked charge. Use **Reopen** on the resulting cancelled slot to enter the correct delivery. History shows the original confirmation and decisions. Closed accounts need an explicit account adjustment. Route changes preserve the original stop reference on past deliveries. Assign customers in stop order and remove them from the previous route before reassigning.

### Offline operation

With the stops page already loaded, ordinary operations queue in browser storage scoped by user and workspace. The same keys replay on reconnect or reopening that user's delivery screen. Keep the page open to sync immediately. A rejected batch stays visible for retry or removal. OTP handovers require a connection and never enter storage. A full offline application launch and offline map navigation are outside this queue.

### Vendor endpoints

Prefix `/api/vendors/{tenantId}/dispatch`.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | /prepare | Materialize schedules using a vendor-local date |
| GET | / | Date, slot, customerId, area, routeId, q, status, sort, page and limit filters |
| POST | /mark | Batch of items with occurrenceId, operationKey, status, optional quantity, proofUrl, reason, confirmPast and otp |
| GET | /{id}/history | All versions and decisions for an occurrence |
| GET | /routes | Route stops and assignable customers |
| POST | /routes | Create or update by id, name, area and ordered customerIds. Set archive to retire |

[Daily stops](screenshots/phase7-deliveries.png) · [Mobile routes](screenshots/phase7-mobile.png)
## Phase 8 · Billing and Khata

Migration 0010 introduces optional automatic billing on TenantPolicy, applied non-cash credit on Invoice and the released portion of PaymentAllocation. Original charge amounts, receipts, refunds, allocations and invoice lines stay protected by PostgreSQL. Runtime grants and RLS restrict reads to the vendor team and the linked customer. Billing mutations require owner or manager access. Only owners set the billing cadence.

Open **Billing** and choose a customer. Enter the date range to view charges, gross collections and refunds in that period. Balances include carry-forward through the end date. Invoice filters include periods that overlap the range and show their current settlement state. The statement orders transactions by business date. A positive closing balance is money owed and a negative balance is an advance. Previous receipts are informational because the opening balance already includes them. Invoice issue and allocation never post a second ledger charge.

* **New invoice** groups unbilled lines. Start weeks on Monday and months on day one. Custom windows can cover up to 367 inclusive dates. Due dates cannot precede the period end. A later adjustment or late delivery can be billed separately in the same period. Invoice numbers include the end date and a unique suffix.
* **Automatic billing** is opt-in. Authenticated workspace entry runs outstanding work. **Run now** also processes closed periods before the local current date, up to 12 per customer per run. Each customer is a separate serializable transaction. Due dates default to seven days from issue. There is no unattended timer when all users are signed out.
* Prepaid purchases post the existing subscription charge once. Consumption uses credits. Per-delivery charges use confirmed quantities and the stored rate. Fixed contracts generate one agreed price per original contract cycle at issue or automation, respecting the opening cutoff. Calendar cycles follow the original day with month-end clamping. A manual adjustment can correct an exceptional fee.
* **Record payment** accepts a decimal string in major units with up to two decimals. A reference is unique per tenant and method. Keep the same UUID operationKey when retrying. Select the subscription to count the receipt toward that subscription's activation rules. General receipts have no entitlement effect. Allocation reserves previous opening dues, then applies available funds to a selected outstanding invoice and other invoices by due date. Unused amounts remain on account. Verified installment receipts use the same allocation engine.
* **Refund / reverse** posts a new entry, releases any required allocations, recalculates settlement and records the affected allocation IDs. For corrections, reverse the incorrect amount and enter the corrected payment with a new reference. This records a refund in the books. The operator handles actual cash or bank movement. **Adjust** posts a signed charge or discount. Issue it to reflect the adjustment on a separate invoice or credit note.
* **Remind** sends at most one in-app reminder per connected account per local day. For an offline customer use PDF sharing. Chrome must be installed on the API host for Playwright PDF rendering. Document generation uses escaped data and no client scripts. The share action uses native file sharing where available, with a download fallback.
* Manual capture uses the PaymentSource contract. A future payment processor must authenticate and verify its events before capture. No Razorpay account, credentials or external transfer are required. Existing signed installment callbacks are separate.

### Billing endpoints

Prefix `/api/vendors/{tenantId}/billing`. The path parameter `id` identifies the customer. All financial commands except automation and run take a UUID operationKey.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | / | Summary filtered by customerId, from and to |
| GET | /{id}/ledger | Invoices, receipt allocations, opening and history |
| GET | /{id}/document | PDF. Use type statement, invoice or receipt. Pass document id for the latter two |
| POST | /{id}/invoices | period, start, end, due |
| POST | /{id}/payments | amount, date, method, optional reference, notes, subscriptionId and invoiceId |
| POST | /{id}/adjustments | amount, kind EXTRA or DISCOUNT, description |
| POST | /{id}/refunds | paymentId, amount and reason |
| POST | /{id}/reminders | Send balance reminder |
| POST | /automation | frequency OFF, DAILY, WEEKLY or MONTHLY |
| POST | /run | Process closed cycles |

Customers use GET `/api/customer/workspaces/{tenantId}/billing` and its `/document` endpoint. Identity comes exclusively from the active link.

[Invoicing](screenshots/phase8-invoices.png) · [Mobile statement](screenshots/phase8-ledger-mobile.png)
## Phase 9 · Customer workspace

Migration 0011 adds private profile preferences, structured request details and decisions to existing tickets, scoped access to messages and an active-link-only payment projection. It also allows positive changes in either direction on quantity requests. Migration 0012 restricts changes to current subscription food preferences to vendor approval and alerts the vendor when a customer posts. Neither migration changes imported balances, prices or subscription purchase dates.

Use **My vendors** to enter a code, open a shared invitation, or choose a QR image. The browser decodes the image locally. Review the code before requesting access. Approved connections appear in the vendor selector. Rejected and unlinked connections remain visible separately. Disconnecting removes access immediately. Service and financial obligations continue until the vendor processes a separate cancellation. To reconnect, request the same code and approve against the matching CRM record.

The five main customer destinations are available in the mobile bottom bar.

* **Home** shows outstanding and advance amounts, alerts, recent and upcoming meals, vendor plans, subscriptions, menu and request history. Pick a plan to request activation. A vendor approval reuses the subscription service, including overlap checks and any required advance. For renewal or cancellation use the selected subscription. Approval starts a new purchase on the approval day or renews from the next eligible date. Price changes require a fresh request. Pause and resume follow the original plan permissions. In **Extra meal**, select the replacement quantity checkbox to reduce or replace the total. The new amount must be positive. Use skip for zero.
* **Meals** filters a calendar or list by month, day and meal. The monthly total counts confirmed quantities. Report an issue from a dated row to preserve its reference. A missing schedule can also be reported directly under Support.
* **Billing** shows the linked customer's invoices, receipts, credits, UPI details where configured and account statement. Imported payments are separately labeled. Downloads use the authenticated account.
* **Support** tracks requests, complaints and conversations. Attach a small photo or an HTTPS link. The browser compresses photos and the API re-encodes validated JPEG, PNG or WebP input to JPEG. Attachments live in the existing private ticket thread. Use restricted links for externally hosted files. Reopen a conversation by filing a new complaint after resolution.
* **Profile** updates personal details and allows up to eight additional addresses. Preferences apply to the personal dashboard. Send vendor-specific changes to apply a saved address or subscription meal preference. New activation requests use the saved meal preference. Notification options control visibility of payment and service alerts. Use the existing password reset, device sessions and sign-out controls.

Vendors open **Support**. Review the change, add a response and choose In progress, Approved or Rejected for service requests. Resolve a complaint with a response. A service approval runs the underlying subscription or address change, message, decision, alert and audit in a single transaction. Failed decisions leave the request open.

### Customer and vendor API

Customer prefix `/api/customer/workspaces/{tenantId}/care`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | / | Available plans, vendor payment details, recent deliveries, balance and alerts |
| GET | /deliveries | Calendar with optional month YYYY-MM |
| GET | /tickets | Own messages, decisions and complaint history |
| POST | /tickets | category, subject, message, optional occurrenceId and attachment |
| POST | /tickets/{id}/replies | message and optional attachment |
| POST | /requests | ACTIVATE with a plan target, RENEW, CANCEL or PREFERENCE with a subscription target, ADDRESS with address |
| POST | /read | Acknowledge notifications |
| POST | /disconnect | Requires confirm set to true |

Additional paths include the following.

| Method | Path | Purpose |
| --- | --- | --- |
| POST | /api/onboarding/customer/profile | Personal details, address book, preferences and notification flags |
| GET | /api/vendors/{tenantId}/support | Vendor complaint and request history |
| POST | /api/vendors/{tenantId}/support/{id}/decision | status, message and optional attachment |
| POST | /api/customer/workspaces/{tenantId}/subscriptions/{id}/extra-meals | Send exactly one of extraQuantity or requestedQuantity |

Existing connection, schedule, menu, self-service, session and reset endpoints remain available in Swagger at `/api/docs`. See also [subscription APIs](subscription-api.md) and [account rules](accounts.md).

[Customer dashboard](screenshots/phase9-dashboard.png) · [Customer finances](screenshots/phase9-finance.png) · [Calendar](screenshots/phase9-calendar-mobile.png) · [Complaint](screenshots/phase9-support-mobile.png) · [Profile](screenshots/phase9-profile-mobile.png) · [Vendor decision](screenshots/phase9-vendor-support.png)
