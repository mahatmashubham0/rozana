# Phase 15 · Search, campaigns and performance

Use the [workspace setup](../README.md) and [vendor publishing guide](marketplace-discovery.md). This phase reads the existing PostgreSQL views and customer records. It adds no migrations and imports no vendors. Use a consistent public `SITE_URL` and `WEB_ORIGIN` when deploying.

## Public routes

| Route | Content and indexing |
| --- | --- |
| `/`, `/explore`, `/become-a-vendor`, `/about` | Public introduction, category directory, vendor onboarding information and service overview. |
| `/tiffin` | Server-rendered directory for the first unfiltered page. Eligible for indexing with genuine coverage. Filter and search URLs point to the clean category URL and use noindex. |
| `/tiffin/{city}`, `/tiffin/{city}/{area}` | A city lists serviceable neighbourhoods and a locality shows the kitchens delivering there. Empty or unknown areas return HTTP 404. |
| `/tiffin/{city}/{area}/{slug}` | Server-rendered storefront with breadcrumb and Service JSON-LD, published prices, menu and social preview. Paused, suspended and unavailable listings return 404. |
| `/contact` | Support and account recovery. Add `PUBLIC_CONTACT_EMAIL` to display a public mailbox and make the page indexable. |
| `/blog`, `/blog/choosing-a-tiffin-plan` | A short guide to comparing meal credits, expiry, skip policies and weekly versus monthly plans. |
| `/campaign/weekly-lunch`, `/campaign/kitchen-partners` | Dedicated campaign pages for prospective customers and owners. Both use noindex. |

The dynamic [sitemap](http://localhost:3000/sitemap.xml) omits disabled categories, demo kitchens, private pages, tracking endpoints, campaign variants and search results. The [robots file](http://localhost:3000/robots.txt) allows public images. The application's access controls still protect private data independently. The app reads public pages from restricted views using Prisma. Area availability comes from coverage and delivery radius, so a kitchen can serve a neighbourhood other than its own.

### New API endpoints

See [Swagger](http://localhost:3301/api/docs) for the request parameters and existing marketplace operations.

| Route | Behaviour |
| --- | --- |
| `GET /api/public/pages?after={slug}` | Up to 250 current public storefront paths, ordered by slug, with the next cursor. Pass no cursor to start. |
| `GET /api/public/places?category=tiffin` | Grouped service areas with city, locality and the number of kitchens. Both index endpoints always exclude demos. |
| `GET /api/public/vendors?category=tiffin&serviceCity=indore&organic=1` | City-wide coverage for listings. The existing paired city and area filters still support locality searches. |
| `GET /api/marketplace/outcomes/{tenantId}` | Signed-in customer with an active link only. Returns up to 50 recent active marketplace subscriptions and 50 posted receipts, with internal IDs and creation times for local deduplication. No amounts or customer details. |

## Configure measurement

All provider integrations default to off. Keep the flags and identifiers in `frontend/.env.local` or the deployment environment. Rebuild and restart the frontend after changing these settings.

| Setting | Purpose |
| --- | --- |
| `SEARCH_CONSOLE_VERIFICATION` | Optional Google verification token for the public site's head. It is independent of analytics consent. |
| `MARKETING_ENABLED` | Explicitly set to `true` only after reviewing provider accounts, tag configuration and the consent text. A correctly formatted provider ID is also required. |
| `GA4_ID` | Google Analytics measurement ID beginning with `G-`. |
| `GTM_ID` | Tag Manager container beginning with `GTM-`. Avoid configuring the same destination both directly and through the container. |
| `META_PIXEL_ID` | Numeric Meta Pixel identifier. Automatic configuration is disabled. |
| `GOOGLE_ADS_ID` | Google Ads ID beginning with `AW-`. Supply at least one conversion label from that account. |
| `ADS_REGISTRATION_LABEL`, `ADS_REQUEST_LABEL`, `ADS_ACTIVATION_LABEL`, `ADS_PAYMENT_LABEL` | Separate conversion actions for completed onboarding, submitted subscription request, activation and posted payment. An empty label skips that conversion. |
| `CAMPAIGN_CODES` | Comma-separated public campaign tokens, such as `local,newsletter,weekly-lunch`. Keep personal identifiers out of this list. |

Example campaign URL with the example tokens configured

```text
/campaign/weekly-lunch?utm_source=local&utm_medium=newsletter&utm_campaign=weekly-lunch
```

Only configured tokens in the five UTM fields are retained for the tab after permission. Referral information is reduced to a channel such as search, social or referral. Tag scripts run asynchronously in a sandboxed frame without same-origin access. The frame receives fixed event names and approved campaign labels. It receives no account IDs, precise locations, query text, financial amounts, customer contact fields or raw referring URLs. External providers still receive network requests from the visitor's browser after opt-in.

The footer's **Cookie preferences** control appears when integrations are configured. Visitors can decline, opt in or withdraw their choice. Withdrawal removes the frame and clears local attribution and deduplication state. Do Not Track and Global Privacy Control suppress optional tags. Permission lasts up to 180 days. A new provider setup should be reviewed before enabling it.

### Event semantics

| Event | Recorded when consent is present |
| --- | --- |
| `page_view`, `category_viewed`, `vendor_viewed` | A public page, category or storefront is viewed. |
| `location_selected`, `search_performed` | The delivery area changes or a debounced kitchen search returns. No coordinates or search string are forwarded. |
| `plan_viewed`, `join_vendor_clicked` | A plan review opens or the visitor clicks Join vendor. |
| `become_a_vendor_clicked`, `registration_completed` | A user chooses the vendor introduction or completes profile setup. |
| `subscription_request_submitted` | The API accepts a plan request. |
| `subscription_activated`, `payment_completed` | The customer returns to their linked workspace and its API confirms an active marketplace subscription or posted receipt created after consent. A pending report is excluded. |

Outcome events reflect what a consenting customer sees in the browser. A customer who never returns may have no event. Deduplication is local to the browser and can be lost when storage is cleared. Use the existing financial records for reconciliation. No advertising or analytics provider account was linked in development. The offline test verifies event dispatch and consent boundaries with intercepted scripts. Live provider receipt, attribution and Search Console ownership require deployment credentials and verification.

### Review and reproduce

Run `SCREENSHOTS="$PWD/docs/screenshots" npm run test:browser` from the workspace root. The tests use ports 3390, 3391 and 3393, a temporary PostgreSQL cluster, a production Next.js build and local Chrome. The consent test intercepts all provider requests before they leave the browser. The SEO test opens server-rendered pages with JavaScript disabled.

[City](screenshots/phase15-city.png) · [Locality](screenshots/phase15-area-mobile-viewport.png) · [Weekly lunch](screenshots/phase15-campaign-mobile-viewport.png) · [Consent](screenshots/phase15-consent-mobile-viewport.png)
The final application build passed TypeScript and production compilation. The API and integration suites passed 44 checks. The completed Chrome rerun passed 19 scenarios, including the posted receipt check. The test driver paused when the shared session lookup quota approached its limit. No API throttling policy changed.

## Production build audit on 19 December 2026

The mobile homepage was measured in three fresh local Chrome 151 sessions with Lighthouse 12.8.2 and simulated mobile throttling. Next.js ran in production mode against an isolated API with an empty directory and optional marketing tags disabled. No HTTP errors appeared in these three runs.

| Run | Performance | Accessibility | Best practices | SEO | First contentful paint | Largest contentful paint | CLS | Blocking time |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 97 | 100 | 100 | 100 | 0.93 s | 2.41 s | 0.0012 | 93 ms |
| 2 | 95 | 100 | 100 | 100 | 1.38 s | 2.87 s | 0.0012 | 84 ms |
| 3 | 95 | 100 | 100 | 100 | 1.37 s | 2.81 s | 0.0012 | 58 ms |

Median LCP improved from 3.11 seconds in Phase 14 to 2.81 seconds. Only the first run met the 2.5-second target. The responsive hero uses a smaller 384-pixel AVIF source. Category images have low priority, the nearby section loads as it approaches the viewport, and the plan request dialog is loaded on demand. Rendering delay was the largest remaining component in the Lighthouse mobile simulation.

A separate Chrome mobile simulation at 4× CPU throttling recorded an 80 ms interaction sample across nine menu and search interactions. Field p75 INP remains unmeasured. Recheck on real devices with published inventory and the intended production hosting. Repeat the [mobile audit command](marketplace.md#mobile-homepage-audit) against that build.

For provider setup, review the [Google tag commands](https://developers.google.com/tag-platform/gtagjs/reference), [Google consent controls](https://developers.google.com/tag-platform/security/guides/consent) and [Google Ads conversion actions](https://support.google.com/google-ads/answer/7548399). Keep real provider IDs and conversion labels out of the test fixtures.
