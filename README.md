# Razona · Subscription & Tiffin Management Platform

Next.js, NestJS, Prisma and PostgreSQL in one npm workspace. The browser talks to the same-origin Next.js `/api` proxy. Local PostgreSQL runs in Docker. Vendors manage customer CRM profiles, migrated balances, subscription meal plans, individual and combined tiffin schedules, lifecycle transitions (activate, pause, resume, skip, leave, extra meals, renew, cancel), daily/weekly Veg/Non-Veg/Custom menus, kitchen holidays, and dashboard preparation counts. Linked customers can review balances, skip meals within vendor timezone cutoffs, request vacations or extra meals, and view menus from their portal. New prepaid subscriptions support verified installments, unit reservations, delivery confirmation, limited overdraft, refunds and renewal credits. Vendors can dispatch routes, issue invoices, record payments, send reminders and handle customer requests. Customer accounts include a delivery calendar, financial history, support and personal preferences. Invoice PDFs are general customer statements without a tax calculation engine.

[Deploy Rozana on Netlify, Render and Neon](docs/deployment.md)

[Search, campaign settings and measurement · Phase 15](docs/marketplace-launch.md)

[Marketplace discovery and subscriptions · Phases 13–14](docs/marketplace-discovery.md) · [Public website and location picker · Phase 12](docs/marketplace.md)

[Phases 7–9 guide, endpoints and screenshots](docs/operations.md)

[Subscription accounts, payment verification and delivery](docs/accounts.md) · [Subscription, Plan & Menu API](docs/subscription-api.md) · [Customer API, examples and screenshots](docs/customer-api.md) · [Phase 4 API, metric definitions and screenshots](docs/vendor-api.md)

## Start an existing checkout

From `~/Documents/projects/serviceapp/razona` use Node 24, npm and Docker Compose v2 or newer. After updating dependencies, install the lockfile with `npm ci` before running setup. If the development servers are already running, use the existing instances or stop them with Ctrl+C in their terminals before restarting.

```sh
npm run db:up
npm run db:deploy
npm run db:generate
npm run db:runtime
```

Install Google Chrome on the API host to enable invoice, receipt and statement PDFs. QR scanning uses the local jsQR dependency. Migrations 0009 through 0015 are additive workflow upgrades with revised constraints and policies. Apply them in order using the commands above. Avoid db push and reset.

Then start the two servers in separate terminals.

```sh
npm run dev:backend
```

```sh
npm run dev:frontend
```

Use [localhost:3000](http://localhost:3000) consistently in the browser. The local API listens on 127.0.0.1:3301. [Swagger UI](http://localhost:3301/api/docs) and [OpenAPI JSON](http://localhost:3301/api/docs-json) are available outside production. To change ports, update WEB_ORIGIN, PORT and API_ORIGIN together and restart both servers.

### First setup on another machine

1. Run `npm ci`. Copy `.env.example` to `.env` and `frontend/.env.example` to `frontend/.env.local` without overwriting existing files.
2. Set a random URL-safe PostgreSQL password in both root settings. The example maps port 55432 on loopback to 5432 in the container. Keep the URL, user, database and port consistent. Use an empty database initially or an existing Razona database with its matching migration history. Compose reuses the named volume. Changing initial Compose credentials does not change an existing database password.
3. Run the four setup commands above in order. The first three configure PostgreSQL 16, apply pending migrations and generate Prisma Client. The local `db:runtime` command provisions a non-owner role, applies `prisma/runtime.sql` and generates a private `backend/.env` with its own URL. It never replaces an existing role or credentials. Keep this file. If the role exists but credentials were lost, use an administrator-managed rotation.
4. Run `npm run db:validate` and `npm run build`. Run `npm run db:down` to stop Compose while retaining data. Use migrations instead of db push because the SQL includes constraints, functions and forced RLS.

## Configuration

| Location | Settings |
| --- | --- |
| .env | Compose and Prisma migration credentials only. Never supply this owner URL to the application. |
| frontend/.env.local | PLATFORM_NAME and optional PLATFORM_LOGO set marketplace branding. SITE_URL sets the public canonical origin. API_ORIGIN controls the internal proxy target. Rebuild after changing these. |
| backend/.env | APP_DATABASE_URL, WEB_ORIGIN, PORT, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, SMTP_URL and MAIL_FROM. The backend also reads PLATFORM_NAME from the frontend env file unless overridden. |

**Google OAuth** uses the [Google OpenID Connect flow](https://developers.google.com/identity/openid-connect/openid-connect). Create a Web client, set its authorized redirect URI to `http://localhost:3000/api/auth/google/callback`, configure consent and test users, then set both Google variables in backend/.env. Restart the API. New Google users choose their role on Register. Existing users sign in on Login. Google accounts are keyed by the verified subject. Email matches alone never merge accounts. The Google button is disabled without credentials.

**Password recovery** uses an expiring single-use link. In local development with SMTP_URL empty, request a reset at /forgot-password, then open the newest private text file under backend/.mail. It contains the complete link. Never share the file or commit it. With SMTP configured, use an authenticated SMTP URL and a verified sender in MAIL_FROM. The generic HTTP response acknowledges a request, not delivery. Monitor mail failures in the API logs. Production startup requires HTTPS WEB_ORIGIN and both mail variables.

## Try the flows

- Register a vendor with a 12–128 character password. Complete the business profile. Only an enabled TIFFIN category is accepted. RO Water and Milk are disabled. Open Invitations to copy the vendor code, share the link or download its QR. Use a reachable HTTPS WEB_ORIGIN for cross-device invitations.
- Sign out. Register a customer, complete their personal profile, and request a connection with the code. Repeat for another vendor. An existing connection is preserved. In the vendor workspace open Join requests and verify the person before approving a matching profile or creating a new one.
- Sign in again to resume incomplete setup or reach the right dashboard. Existing owner/manager memberships are switchable. A vendor can create one initial business here. The account can hold multiple memberships and customer links. The registration role is an onboarding preference, never a global permission.
- Open Sessions to view devices and revoke another sign-in. Resetting a password revokes all sessions. The current device can sign out even after the access cookie expires.

## API overview

Paths below are relative to /api. Mutations require the configured Origin and use JSON. Browser requests carry the HttpOnly cookies automatically. Access expires in 15 minutes. Refresh rotates both random tokens atomically within a fixed 30-day session. Only hashes are persisted. Cookies use SameSite=Lax and enable Secure on HTTPS.

| Method and path | Purpose |
| --- | --- |
| POST /auth/register | name, email, password, role (VENDOR or CUSTOMER). Starts a session. |
| POST /auth/login | email and password. Returns the continuation route. |
| GET /auth/options | Google configuration availability |
| GET /auth/google and /auth/google/callback | Browser redirects with state, PKCE and nonce. Pass role on first registration. |
| POST /auth/forgot-password | email, generic 202 response |
| POST /auth/reset-password | token and new password, invalidates all existing sessions |
| POST /auth/refresh and /auth/logout | Rotate or clear cookies, 204 on success |
| GET /auth/me | Account, accessible workspaces and server-selected destination |
| GET /auth/sessions and DELETE /auth/sessions/{id} | List and revoke owned sessions |
| POST /onboarding/vendor | name, businessName, phone, address, city, serviceType TIFFIN and optional area, gstNumber, upiId |
| GET /onboarding/vendor/{tenantId} | Authorized owner or manager profile |
| POST and GET /onboarding/customer | name, phone, address and city for the personal customer profile |
| POST /onboarding/connections | joinCode, creates a pending request only |

[Vendor API details](docs/vendor-api.md) cover GET dashboard and revenue, PUT profile and settings and PATCH notifications/read under `/api/vendors/{tenantId}`.

## Prepaid accounts

In **Meal plans** create a prepaid plan, select Lunch and Dinner, set the price and choose automatic credits. A 30-day daily schedule with one of each gives 60 meals. Set the advance, approval, delivery code, overdraft and renewal rules before assigning the plan.

Open a customer in **Subscriptions**. Use **Payments** to report and verify receipts. Use **Delivery** to confirm handover or record a failure. Use **Ledger** to inspect the history. Approved linked customers have the same account in their customer portal, with read-only financial history and payment reporting.

Run **Sync schedules & expiry** on Overview each business day to roll the existing schedule window and finalize expired accounts. Dates and eligibility are always checked using the vendor timezone. See [account rules, API and external payment setup](docs/accounts.md).

## Isolation and deployment

Migration 0008 adds subscription accounts to the Phase 6 schema. Use the startup commands above, including the restricted role grants. The migration leaves historic terms, imported balances and receipts unchanged. New prepaid assignments and renewals use the new ledger. Never recreate an old receipt as a new installment.

Migration 0006 adds pricing and quantity defaults, contact constraints, an earlier balance and CRM audit policies. Back up production data before deployment. Reconcile any duplicate phone numbers or email addresses within an existing business first, including archived profiles. No migration merges or removes customer records. Apply `npm run db:runtime` after the migration. [Read the CRM guide](docs/customer-api.md) for the import rules and access model.

Migration 0005 retains existing codes and records. It adds an active flag, logo, reminder and meal settings, dashboard indexes and a pending-join notification trigger. Apply `npm run db:runtime` after deployment to update restricted role grants. Only owners can edit the profile and policies. An active manager may view the workspace, share invitations and manage personal alerts.


The app checks that the current database role is razona_runtime without superuser or BYPASSRLS rights. Protected requests authenticate the access hash and check expiry, revocation and user status. Transaction-local actor and tenant settings are set from the verified session and requested workspace. Membership and PostgreSQL RLS both restrict vendor reads. Never expose database credentials or arbitrary SQL to browsers.

Migration 0004 adds only onboarding and auth fields plus three limited security-definer functions for current-user workspace discovery, initial owner setup and pending joins. Public execution is revoked. The migration owner must be able to provision across forced RLS. Keep that role separate from the API. For managed deployments have the DBA provision a restricted role and apply prisma/runtime.sql. Use a trusted HTTPS reverse proxy, set the external origin exactly, configure service secrets outside source control and restrict the database network. Production deployment, end-user email verification for password signup, distributed throttling, durable mail queues and additional business permissions are outside this local release. Nest throttling is in memory and sees the proxy address. Configure trusted client IP handling and shared limits before serving external traffic.

## Tests

```sh
npm run test:auth
npm run test:browser
```

Run as a non-root Linux user with PostgreSQL server tools, pg_config, psql and btree_gist installed locally. Browser tests also need Google Chrome and free loopback ports 3390, 3391 and 3393. The scripts use a new temporary PostgreSQL cluster with a private Unix socket, apply all migrations and run SQL and API tests. They leave the Compose database untouched. The browser suite additionally builds a test frontend and runs headless Chrome. It checks desktop and mobile rendering, date filters, edits, logo upload, invitations, pending requests, notifications, chart values, CRM imports, editing, archive and restore, history and approval. The suite also covers offline delivery replay, reversals, imported credits, invoice reconciliation, partial and advance receipts, plan requests, support and disconnect isolation. Run `SCREENSHOTS="$PWD/docs/screenshots" npm run test:browser` to reproduce desktop and mobile captures with isolated fixtures. OAuth tests stub Google's token exchange and verification at the provider boundary. Reset tests use a private local mailbox. No external emails or Google accounts are used.

[Database design](docs/database.md) · [Original foundation review](docs/review.md)
