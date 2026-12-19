# Marketplace discovery and subscriptions

Phases 13 and 14 extend the [public website](marketplace.md) and the existing customer and vendor panels. Tiffin is the enabled service. RO Water and Milk remain previews.

## Review locally

Use the [workspace setup](../README.md) and open [localhost:3000](http://localhost:3000). Apply migrations 0014 and 0015 with `npm run db:deploy`, then run `npm run db:generate` and `npm run db:runtime`. Existing vendors remain private until they publish.

1. As an owner, create an active plan in **Meal plans**. Fixed and prepaid offers need a validity period. Set up the weekly menu if you want to share it.
2. Go to **Vendor → Marketplace**. Confirm the public name and slug, add photos, describe the food and enter opening hours. Check the kitchen coordinates, radius and areas served. Select plans, menu entries and payment methods, then preview, approve and publish. The owner approves the public content. There is no separate platform moderator in this flow.
3. Visit [Tiffin services](http://localhost:3000/tiffin) in another browser. Choose a covered locality. Search by vendor, food or area. Filters, sort and page are shareable in the URL. The location picker supports Vijay Nagar in Indore and Adajan and Vesu in Surat. Extend the locality directory before launching elsewhere.
4. From a storefront, compare up to three plans on this browser or save a kitchen as a signed-in customer. Choose **Join vendor** for a connection alone or **Subscribe now** to request a plan. The same tab remembers the selected plan for 30 minutes through login or registration.
5. Confirm a saved or new delivery address, start date, weekdays, payment method, price and policies. Submission creates a pending request and, if necessary, a pending connection. The public flow never charges a payment method.
6. In **Join requests**, review a new connection and match the registered account with an existing CRM customer or create one. In **Marketplace**, approve or decline the plan. An owner or manager can handle requests. Approval creates the subscription with the existing scheduling, credit and payment rules. Delivery dispatch uses the confirmed address for this subscription. Track the result in [My plans](http://localhost:3000/my-plans).

### Publication and availability

- Delivery coverage requires both the selected service area and the vendor's radius. Distance is an estimate from the kitchen to the locality centre. Street addresses are confirmed by customers and are not geocoded.
- The public menu and policy descriptions are snapshots. Keep them consistent with operating settings. Editing a plan or its meal slots can hide it until the owner approves the new version. A store needs at least one eligible plan and area to be discoverable.
- Turning off new requests keeps the storefront visible. Unpublishing hides the storefront and its photos and retains the settings. Neither action cancels existing subscriptions. Existing QR and code invitations use the separate CRM flow.
- A change in the published version, price or schedule prevents approval on old terms. If terms have changed or the start date has passed, decline the pending request and ask the customer to review and submit again. Rejecting or disconnecting a customer link closes its outstanding marketplace requests.
- Verified ratings require an approved review tied to a delivery in the same business. No reviews are fabricated. The public page omits the section if no approved reviews exist.

## API guide

Use [Swagger](http://localhost:3301/api/docs) for request schemas. All paths below follow `/api`. Authenticated operations use the existing session cookies. Browser mutations require the configured web origin.

| Method and path | Access and purpose |
| --- | --- |
| `GET /public/vendors` | Guest directory with matching offers, starting price and distance when scoped. |
| `GET /public/vendors/{category}/{city}/{area}/{slug}` | Guest storefront with current plans, service areas, menu, policies, FAQ and approved reviews. |
| `GET /public/images/{id}` | Public WebP photo attached to a discoverable storefront. |
| `GET /vendors/{tenantId}/marketplace` | Owner editor, available plans, menus and reference areas. |
| `PUT /vendors/{tenantId}/marketplace` | Owner publishes reviewed settings with `approved: true`. The slug remains fixed after first publication. |
| `DELETE /vendors/{tenantId}/marketplace` | Owner unpublishes the storefront. |
| `POST /vendors/{tenantId}/marketplace/images` | Owner uploads one JPEG, PNG or WebP as multipart field `photo`, up to 3 MiB. |
| `GET /vendors/{tenantId}/marketplace/images/{id}` | Private owner preview of an uploaded photo. |
| `GET /marketplace/favorites` | Customer's saved live slugs. |
| `PUT /marketplace/favorites/{slug}`, `DELETE /marketplace/favorites/{slug}` | Save or remove a favourite. |
| `GET /marketplace/{slug}/context` | Customer's saved addresses and connection status with that kitchen. |
| `POST /marketplace/{slug}/join` | Request a connection only. |
| `POST /marketplace/{slug}/requests` | Request a subscription. Supply the offer key as `planId`, quoted decimal string `price`, storefront `revision`, city and area slugs, address, payment, ISO start date, weekdays from 1 (Monday) to 7 and `confirmed: true`. |
| `GET /marketplace/requests` | Most recent 50 subscription requests for the signed-in customer across vendors. |
| `GET /vendors/{tenantId}/marketplace/requests` | Owner or manager inbox, up to 100 oldest pending requests. |
| `POST /vendors/{tenantId}/marketplace/requests/{id}` | Owner or manager submits `decision` as `APPROVE` or `REJECT`. |

Example [vegetarian lunch search](http://localhost:3000/tiffin?city=indore&area=vijay-nagar&diet=VEG&slot=lunch&sort=price). The directory takes paired city and area slugs, `category`, `q`, `diet`, `slot`, `cadence`, `min`, `max`, `km`, `rating`, `featured=1`, up to six comma-separated `slugs`, `page` and `limit` up to 24. Sort by `nearest`, `price`, `name`, `rating` or `popular` (number of approved reviews). Nearest and distance filters require a location. Unknown or unavailable stores return 404. Invalid selections return 400 and duplicate or stale requests return 409.

## Data boundaries

Migration 0014 adds Storefront, StoreCoverage, ListedPlan and StoreReview. Migration 0015 adds StoreImage, StoreFavorite and MarketRequest. Tenant-specific records use PostgreSQL row-level security and the runtime role. Public discovery reads restricted views through Prisma. The API omits tenant keys, CRM contacts, join codes, private account records and unit costs. Private previews use a separate owner endpoint.

The database permits a single pending request per customer, vendor and plan. A customer can connect to multiple businesses, and request different plans within one business. Approval validates current terms and writes the subscription and decision in the same transaction. Existing subscription overlap and credit rules still apply.

## Verification

Run these from the workspace root with PostgreSQL tools, Chrome and the workspace dependencies installed.

```sh
bash tests/validate-migrations.sh
SCREENSHOTS="$PWD/docs/screenshots" npm run test:browser
```

The suite creates a private temporary PostgreSQL instance, loads the migrations, checks row isolation, runs API tests, builds Next.js and exercises desktop and mobile Chrome. The development fixtures in `tests/storefront-fixtures.mjs` require the test database and its private socket. They include different kitchens, locations, menus and prices. The marketplace screenshots use those fixtures and test accounts. The suite leaves the Docker database untouched.

The local verification on 18 December 2026 passed 44 API and integration tests and 16 Chrome scenarios. The browser checks detect unexpected server failures and rate limits, including requests made by Next.js during rendering. The dashboard revenue test intentionally checks an invalid date range and expects HTTP 400.

**Shared proxy limit.** The API currently counts identity reads by IP, so customers behind one Next.js proxy can share its 180 reads per minute. An unpaced regression run reached HTTP 429. The final test run waited for quota to recover between groups and completed 181 identity reads without a 429. Assess this limit against expected traffic before launch.

[Directory](screenshots/phase13-directory.png) · [Mobile filters](screenshots/phase13-filter-mobile-viewport.png) · [Storefront](screenshots/phase13-storefront.png) · [Mobile storefront](screenshots/phase13-vendor-mobile-viewport.png)

[Owner settings](screenshots/phase14-settings.png) · [Comparison](screenshots/phase14-comparison.png) · [Checkout](screenshots/phase14-checkout-mobile-viewport.png) · [Favourites](screenshots/phase14-favourites-mobile-viewport.png) · [Approval inbox](screenshots/phase14-inbox-viewport.png) · [My plans](screenshots/phase14-approved.png)

## Mobile homepage audit

Three fresh Lighthouse 12.8.2 runs used Chrome 151 with the mobile preset and simulated throttling. The local Next.js production build served the guest homepage against a local API with no live kitchens in the selected launch area. The runs preceded the final change to private vendor link prefetching. No failed API requests appeared in the audits.

| Run | Performance | Accessibility | Best practices | SEO | FCP | LCP | CLS | Total blocking time |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 96 | 100 | 100 | 100 | 0.94 s | 2.68 s | 0 | 114 ms |
| 2 | 93 | 100 | 100 | 100 | 0.92 s | 3.11 s | 0.0012 | 102 ms |
| 3 | 93 | 100 | 100 | 100 | 1.38 s | 3.11 s | 0.0012 | 54 ms |

The median LCP of 3.11 seconds exceeds the 2.5-second goal. The separate mobile Chrome interaction sample measured 72 ms across nine menu and search interactions with 4× CPU throttling. Field p75 INP remains unmeasured. Recheck with real production traffic and published kitchens. See [audit instructions](marketplace.md#mobile-homepage-audit).
