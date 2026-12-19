# Phase 12 · Marketplace

See [Phases 13 and 14](marketplace-discovery.md) for public listings, storefronts, vendor publishing and subscription requests.

Open [the homepage](http://localhost:3000/) without signing in. The public site and customer area share navigation. The vendor CRM keeps its own layout and access controls.

| Page | Behaviour |
| --- | --- |
| `/` | Search by location, open a service, learn how connections work, or start vendor registration. |
| `/explore` | Filter the database category list by service or common meal terms. |
| `/tiffin` | Select an area, filter published kitchens or connect directly using the vendor code flow. |
| `/water-can` and `/milk` | Preview upcoming categories. No purchase or signup for these services. |
| `/become-a-vendor` | Visit vendor registration or return to the vendor workspace. |
| `/customer`, `/my-plans`, `/account` | Authenticated customer overview, meals and profile respectively. The same vendor switcher and account permissions apply. |
| `/vendor` | Existing private CRM. |

## Run locally

Follow [the workspace setup](../README.md). Apply migrations through `0015_marketplace_actions`, regenerate the Prisma client and run `npm run db:runtime`. Existing vendor and customer rows are left in place. Restart the API and frontend if needed. Use `localhost:3000` consistently for browser origin checks.

Set `SITE_URL` to the canonical public URL in `frontend/.env.local` before building. Set `PLATFORM_NAME` and optionally `PLATFORM_LOGO` to a local asset such as `/brand.svg` in `frontend/public`. Leave the logo setting blank to use the tiffin mark. Fonts and illustrative category photography are served locally. The images do not depict a particular vendor's food or products.

## Public API

See the **Public marketplace** section in [Swagger](http://localhost:3301/api/docs). These endpoints require no session. The three endpoints below only return category fields and reference geography.

| Endpoint | Input and response |
| --- | --- |
| `GET /api/public/categories` | Returns slug, title, summary, image key and enabled state ordered by display order and service code. A null public slug hides a service. Server revalidation is five minutes. |
| `GET /api/public/locations/search?q=452010` | Up to eight area suggestions. Optional text up to 80 characters. Words match city, locality or state, digits match the PIN prefix. Limit 90 requests per minute. |
| `POST /api/public/locations/nearby` | JSON body `{"latitude":22.757,"longitude":75.897}`. Returns up to five areas within 5 km, nearest first. Limit 20 requests per minute. |

Each area contains a name, slug, PIN and a city with name, slug and state. A coordinate bounding box reduces candidates before spherical distance calculation. The picker requests browser permission only after a click and rounds coordinates to three decimals. A person confirms the suggested area before it is saved. The app stores the selected locality in this browser, separately from the customer’s delivery addresses. Clear it in the location selector. Neither the database nor browser storage persists GPS coordinates from this flow. Configure any proxy or monitoring software to exclude request bodies and search strings from logs.

The directory starts with [Vijay Nagar in Indore](https://locationpincode.com/pincode/452010/), [Adajan in Surat](https://housing.com/pin-code/adajan-surat-pin-code-395009/) and [Vesu in Surat](https://en.wikipedia.org/wiki/Vesu). Coordinates are approximate reference points. A suggestion makes no claim about delivery coverage. Verify and extend the directory for launch cities before using it for real serviceability decisions.

## Scope and verification

Invitation links and vendor codes continue to work alongside public storefronts. Only approved listings are discoverable. The example kitchens live in the isolated test database. Marketing scripts remain off.

Run `npm run db:validate` and `SCREENSHOTS="$PWD/docs/screenshots" npm run test:browser` from the workspace root. Tests provision temporary PostgreSQL, deploy the migrations, run the API suite, build production Next.js in `.next-browser` and launch Chrome on the local test site. Geolocation is simulated in the tests. They check manual and keyboard search, unsupported areas, explicit GPS confirmation, denial fallback, stored selection, clearing, screen widths, disabled categories, guest protection and signed-in navigation.

[Home](screenshots/phase12-home.png) · [Mobile](screenshots/phase12-home-mobile-viewport.png) · [Location selector](screenshots/phase12-location-mobile-viewport.png) · [Explore](screenshots/phase12-explore.png) · [Area](screenshots/phase12-area.png)

[Signed-in customer dashboard](screenshots/account-customer.png)

## Verification on 18 December 2026

Prisma validation, all 13 migrations in a disposable database, both production builds and 42 API tests passed. Chrome completed all 14 browser checks including guest discovery, protected account routes, CRM, vendor invitations, subscription changes, offline dispatch, billing PDFs and customer self-service. The final server-rendered logo change was also checked through guest navigation, a fresh web build and a separate production browser session with a temporary name and logo. The revenue test deliberately sends an invalid date range and verifies the 400 response.

### Mobile homepage audit

Three fresh Chrome sessions on the local production build. Lighthouse 12.8.2, Chrome/151.0.0.0, mobile preset, simulated throttling. The test server used the local public category API. Scores and timings are lab measurements. Results on deployed infrastructure and customer devices may vary.

| Run | Performance | Accessibility | Best practices | SEO | FCP | LCP | CLS | TBT |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 94 | 100 | 100 | 100 | 1401 ms | 3001 ms | 0.0012 | 66 ms |
| 2 | 93 | 100 | 100 | 100 | 1393 ms | 3118 ms | 0.0012 | 102 ms |
| 3 | 94 | 100 | 100 | 100 | 937 ms | 3010 ms | 0.0012 | 91 ms |

Median largest contentful paint was 3.01 s. The 2.5 s target is still open. Recheck render timing under a deployed mobile network before launch.

A separate local Chrome test used a 390 × 844 touch viewport with 4× CPU throttling. The web-vitals INP sample was 96 ms across nine interactions while opening and closing the mobile menu, searching for lunch and closing search. Real-user p75 INP remains unmeasured. No analytics or tracking was enabled.

The earlier three runs before the branding change had a median LCP of 2.67 s. The table reports the final build.

The hero has three pre-sized AVIF sources and a responsive Next.js WebP fallback. To replace it, update the source and all three AVIF sizes in frontend/public/market. The HTML contains the three service cards before hydration. Only public landing pages appear in the sitemap. Account pages inherit or explicitly set noindex.

For a repeatable check, run a production frontend on localhost with the API reachable, then run the following command three times with Chrome installed.

```sh
npx --yes --package=lighthouse@12.8.2 lighthouse http://localhost:3000/ --only-categories=performance,accessibility,best-practices,seo --chrome-flags="--headless" --output=html --output-path=/tmp/razona-audit.html
```
