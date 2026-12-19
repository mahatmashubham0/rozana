# Subscription, meal plan and menu API

See [subscription accounts](accounts.md) for the prepaid credit policy, receipts, delivery confirmation, expiry and renewal behavior added in migration 0008.

Vendor endpoints require an active owner or manager membership session (`OWNER` or `MANAGER`) and tenant RLS context. Customer self-service endpoints require an active customer account linked via an approved `CustomerLink`.

## Database & Security Changes

Migration `0007_subscriptions_plans_menus`:
- Added `PlanCadence` (`DAILY`, `WEEKLY`, `MONTHLY`, `CUSTOM`) and `MealPreference` (`VEG`, `NON_VEG`, `CUSTOM`) enums.
- Extended `Plan` with `cadence`, `billingFrequency`, `deliveryDays`, `mealPreference`, `customPreference`.
- Extended `Subscription` with `mealPreference`, `customPreference`, `notes`, `pausedOn`; updated `protect_row` trigger to allow lifecycle updates to `status`, `effectiveEnd`, `pausedOn`, `updatedAt`.
- Extended `MenuItem` with `preference`, `customLabel`, `sortOrder`.
- Added `WeeklyMenu`, `WeeklyMenuItem`, and `VendorHoliday` tables with `ENABLE + FORCE ROW LEVEL SECURITY`, customer read policies (`customer_read`), customer self-service policies (`own_subscription_extend`, `own_occurrence_scope`, `own_leave_scope`, `own_quantity_scope`, `own_subscription_event_*`), `AuditLog` insert/own-read policies, `SECURITY DEFINER` notification triggers (`notify_leave_request`, `notify_quantity_request`), and `customer_tenant_summary()`.
- Added `SECURITY DEFINER` on `check_cutover()` so customer occurrence updates validate customer cutover dates cleanly under RLS.

## Catalog & Subscription Plan Endpoints (`/api/vendors/:tenantId`)

| Method | Path | Role | Summary |
| --- | --- | --- | --- |
| `GET` | `/catalog` | `OWNER`, `MANAGER` | Business types (`TIFFIN` enabled, `MILK` & `RO_WATER` coming soon), services, and meal slots |
| `POST` | `/catalog/bootstrap` | `OWNER`, `MANAGER` | Ensure default `Tiffin Meal` service & `Breakfast`, `Lunch`, `Dinner` slots exist |
| `PUT` | `/catalog/slots` | `OWNER` | Update meal slot names and start minutes |
| `POST` | `/catalog/services` | `OWNER` | Add an additional enabled service definition |
| `GET` | `/plans` | `OWNER`, `MANAGER` | Paginated subscription plans filterable by `status` (`ACTIVE`/`ARCHIVED`/`ALL`), `cadence`, `pricing`, `q` |
| `POST` | `/plans` | `OWNER`, `MANAGER` | Create individual or combined slot plan (`PREPAID_UNITS`, `FIXED_PERIOD`, `PER_DELIVERY`) |
| `GET` | `/plans/:id` | `OWNER`, `MANAGER` | View plan details and active subscriber count |
| `PUT` | `/plans/:id` | `OWNER`, `MANAGER` | Edit reusable plan template without mutating existing subscription prices |
| `PATCH` | `/plans/:id/archive` | `OWNER`, `MANAGER` | Archive a plan template |
| `PATCH` | `/plans/:id/restore` | `OWNER`, `MANAGER` | Restore an archived plan template |

## Customer Subscription & Lifecycle Endpoints (`/api/vendors/:tenantId`)

| Method | Path | Role | Summary |
| --- | --- | --- | --- |
| `GET` | `/subscriptions` | `OWNER`, `MANAGER` | Filterable list (`ALL`, `ACTIVE`, `EXPIRING`, `PAUSED`, `SCHEDULED`, `EXPIRED`, `CANCELLED`), search, slot |
| `POST` | `/subscriptions` | `OWNER`, `MANAGER` | Assign a plan or custom contract to a customer, check slot/weekday overlap, materialize 35-day occurrences |
| `POST` | `/subscriptions/sync-expired` | `OWNER`, `MANAGER` | Mark subscriptions past effective expiry as `EXPIRED` |
| `GET` | `/customers/:customerId/subscriptions` | `OWNER`, `MANAGER` | List all subscriptions (including Phase 5 migrated contracts) for a customer |
| `GET` | `/subscriptions/:id` | `OWNER`, `MANAGER` | Contract pricing, meal credit balances (`totalMeals`, `consumedMeals`, `remainingMeals`), occurrences, requests & lifecycle events |
| `PUT` | `/subscriptions/:id/schedule` | `OWNER`, `MANAGER` | Configure/update weekday & slot delivery schedule (including imported Phase 5 contracts) without altering pricing or `OpeningBalance` |
| `POST` | `/subscriptions/:id/activate` | `OWNER`, `MANAGER` | Transition `SCHEDULED` → `ACTIVE` (`200`) |
| `POST` | `/subscriptions/:id/pause` | `OWNER`, `MANAGER` | Transition `ACTIVE` → `PAUSED`, cancel scheduled occurrences from pause date (`200`) |
| `POST` | `/subscriptions/:id/resume` | `OWNER`, `MANAGER` | Transition `PAUSED` → `ACTIVE`, optionally extend expiry by paused days (`200`) |
| `POST` | `/subscriptions/:id/cancel` | `OWNER`, `MANAGER` | Cancel subscription (`200`) and cancel future scheduled occurrences |
| `POST` | `/subscriptions/:id/extend` | `OWNER`, `MANAGER` | Extend `effectiveEnd` by N days (`200`) |
| `POST` | `/subscriptions/:id/renew` | `OWNER`, `MANAGER` | Create linked renewal contract (`renewedFromId`) preventing duplicate renewals (`201`) |
| `POST` | `/subscriptions/:id/skip` | `OWNER`, `MANAGER` | Skip individual slot or date range idempotently (`operationKey`), preserve meal credits, extend expiry per `TenantPolicy` (`201`) |
| `GET` | `/subscriptions/:id/occurrences` | `OWNER`, `MANAGER` | Query scheduled/delivered/skipped/leave occurrences in a date range |

## Leave Requests, Extra Meals, Holidays & Menus (`/api/vendors/:tenantId`)

| Method | Path | Role | Summary |
| --- | --- | --- | --- |
| `POST` | `/subscriptions/:id/leave-requests` | `OWNER`, `MANAGER` | Schedule vacation/leave range for whole subscription or specific slot (`201`) |
| `GET` | `/leave-requests` | `OWNER`, `MANAGER` | List customer & vendor leave requests |
| `PATCH` | `/leave-requests/:id/approve` | `OWNER`, `MANAGER` | Approve leave, mark scheduled occurrences `ON_LEAVE`, apply `PER_LEAVE_DAY` extension |
| `PATCH` | `/leave-requests/:id/reject` | `OWNER`, `MANAGER` | Reject pending leave request |
| `POST` | `/subscriptions/:id/extra-meals` | `OWNER`, `MANAGER` | Submit extra meal quantity request (`201`) |
| `GET` | `/extra-meals` | `OWNER`, `MANAGER` | List extra meal requests |
| `PATCH` | `/extra-meals/:id/approve` | `OWNER`, `MANAGER` | Increase `Occurrence.plannedQuantity` without creating charges or consuming prepaid credits prematurely |
| `PATCH` | `/extra-meals/:id/reject` | `OWNER`, `MANAGER` | Reject pending extra meal request |
| `GET` | `/holidays` | `OWNER`, `MANAGER` | List scheduled kitchen holidays |
| `POST` | `/holidays` | `OWNER`, `MANAGER` | Add kitchen holiday (full day or slot-specific), cancel scheduled meals, optionally extend prepaid/fixed expiries (`201`) |
| `DELETE` | `/holidays/:id` | `OWNER`, `MANAGER` | Remove upcoming holiday and re-open cancelled occurrences |
| `GET` | `/menus/daily` | `OWNER`, `MANAGER` | View daily menus (`date`, optional `preference` = `VEG`/`NON_VEG`/`CUSTOM`), falling back to weekly templates |
| `PUT` | `/menus/daily` | `OWNER`, `MANAGER` | Create/update slot menu override for a specific date (`VEG`/`NON_VEG`/`CUSTOM` items) |
| `DELETE` | `/menus/daily/:id` | `OWNER`, `MANAGER` | Delete daily override and revert to weekly template |
| `GET` | `/menus/weekly` | `OWNER`, `MANAGER` | List 7-day × slot weekly menu templates |
| `PUT` | `/menus/weekly` | `OWNER`, `MANAGER` | Save weekly template for a weekday & slot |
| `POST` | `/menus/apply-weekly` | `OWNER`, `MANAGER` | Materialize weekly templates into daily menus across a date range |

## Customer Self-Service Portal (`/api/customer/workspaces/:tenantId`)

| Method | Path | Summary |
| --- | --- | --- |
| `GET` | `/overview` | Connected vendor subscriptions, meal balances, 14-day schedule, pending/approved requests, today & weekly menus, and holidays |
| `POST` | `/subscriptions/:id/skip` | Customer skip enforced against vendor timezone cutoff (`BEFORE_SLOT`, `LOCAL_CLOCK`, `DISABLED`) |
| `POST` | `/subscriptions/:id/leave-requests` | Submit vacation/leave request enforcing `maxLeaveDays` & `leaveNoticeHours` |
| `PATCH` | `/leave-requests/:id/cancel` | Cancel own `PENDING` leave request |
| `POST` | `/subscriptions/:id/extra-meals` | Request extra meal portions subject to vendor approval |

## Business Rules

- **Meal credit preservation**: Prepaid meal consumption derives strictly from `OpeningUsage.consumedUnits + SUM(Delivery.unitsDebited)`. Skipping an eligible meal, marking leave, or closing for a kitchen holiday sets occurrences to `SKIPPED`/`ON_LEAVE`/`CANCELLED`, never debits meal credits, and extends `effectiveEnd` idempotently according to `TenantPolicy`.
- **Example verified in automated suite**: Assign Rahul `30` Lunch meals for ₹3,000 → record `10` confirmed deliveries (`unitsDebited = 1`) → `20` meals remain → skip `2` eligible future days with `PER_SKIPPED_SLOT` extension → `20` meals remain and `effectiveEnd` extends by `+2` days without double-extending on idempotent replay.
- **Dashboard integration**: `GET /api/vendors/:tenantId/dashboard` returns `subscriptions` (`active`, `paused`, `expiring`, `expired`, `upcomingRenewals`) and live `todayStats` breakfast/lunch/dinner preparation counts combining materialized occurrences with active migrated contracts.

## Screenshots

- [Subscription Plans](screenshots/phase6-plans.png)
- [Customer Subscription Detail & Lifecycle](screenshots/phase6-subscriptions.png)
- [Menu Management](screenshots/phase6-menus.png)
- [Customer Portal Self-Service](screenshots/phase6-customer-portal.png)
- [Vendor Meal Requests & Holidays](screenshots/phase6-requests-holidays.png)
- [Vendor Dashboard Integration](screenshots/phase6-dashboard.png)
- [Responsive Mobile View (390px)](screenshots/phase6-mobile.png)

