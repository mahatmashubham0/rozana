# Deploy Rozana from GitHub

Use [mahatmashubham0/rozana](https://github.com/mahatmashubham0/rozana) on the `main` branch. The local folder can stay named `razona`. Deploy the complete workspace from its root. The original DailyServiceApp and local PostgreSQL volume are separate.

| Component | Host | Configuration |
| --- | --- | --- |
| Next.js web | [Netlify Free](https://www.netlify.com/pricing/) | [netlify.toml](../netlify.toml), Node 24, Next runtime |
| NestJS API | [Render Free](https://render.com/docs/free) | [render.yaml](../render.yaml), [Dockerfile](../Dockerfile), Chromium |
| PostgreSQL | [Neon Free](https://neon.com/pricing) | [Prisma migrations](../prisma/migrations), restricted runtime role |

Use free plans and keep paid upgrades disabled. Quotas change. Render Free spins down after 15 idle minutes. A cold start can delay or time out the first request, so let the API wake up before testing again. Avoid retrying a payment until its status is known. Free instances are for evaluation. This configuration has no keep-alive cron, DNS purchase or paid service.

## Current preview

Open [Rozana](https://rozana-app-159.netlify.app) or check [API health through Netlify](https://rozana-app-159.netlify.app/api/health). The frontend proxies to [the Render API](https://rozana-api-asdr.onrender.com/api/health). For routine updates, jump to [Verify and update](#6-verify-and-update). Use the setup steps below only for a new environment.

## 1. Use the existing repository

The project is already on [GitHub](https://github.com/mahatmashubham0/rozana). Connect both hosts to this same repository and the `main` branch. If you already have a local checkout, go directly to step 2. On another machine with Node 24, create a checkout for the migration command in step 3.

```sh
git clone https://github.com/mahatmashubham0/rozana.git
cd rozana
npm ci
```

Keep all credentials in the provider dashboards or the hidden migration prompt. Never commit local environment files.

## 2. Choose the frontend address

Open [Netlify project import](https://app.netlify.com/start), choose GitHub, select `mahatmashubham0/rozana` and reserve an available site name. Use the build settings in step 5. Use the HTTPS address assigned to your own site. This guide calls the actual address `SITE_URL`. The first build needs both URLs from step 5. If Netlify starts a build before you set them, the configuration check will stop that build. Retry after step 5.

Leave `rozana.com` and its DNS records unchanged. All origins below are exact HTTPS origins without a path, port suffix for 443, or trailing slash.

## 3. Initialize a dedicated Neon database

1. Create a fresh Free project in [Neon](https://console.neon.tech/), preferably near the API region. Use PostgreSQL 16. This initializes an empty service without copying your local customers or invoices.
2. Create a strong random password in a password manager, for example 64 random hex characters. Use the Neon SQL editor on the new project to run this **once** after replacing the placeholder. Create the runtime role via SQL because [console-created roles have elevated privileges](https://neon.com/docs/manage/roles). Never grant it ownership, membership in an admin role, or BYPASSRLS.

```sql
CREATE ROLE razona_runtime LOGIN NOINHERIT NOSUPERUSER NOCREATEDB
  NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '<replace-with-random-password>';
```

3. From the workspace root run `npm run db:neon`. Paste the **direct, unpooled** owner connection string from Neon Connect at the hidden prompt. Confirm the hostname and database before typing `deploy`. The script checks both roles, runs pending migrations, applies runtime grants in a transaction and checks migration status. Stop and investigate if the preflight fails. Never use the owner URL in Render, Netlify or Git.
4. Build the runtime URL from the same database and host with the restricted login. Use the real password in the Render secret field only. Example format `postgresql://razona_runtime:<hex-password>@<direct-host>/<database>?sslmode=require&connection_limit=4&connect_timeout=15`. No production URL belongs in an example file.

## 4. Deploy the API

Open [the Rozana Blueprint on Render](https://render.com/deploy?repo=https://github.com/mahatmashubham0/rozana) or choose **New → Blueprint** in the [Render dashboard](https://dashboard.render.com/). Authorize just this GitHub repository, select `main` and review the plan before applying. The Blueprint declares one Free web service. It generates a persistent delivery OTP secret. Leave the repository root as the Docker context. Render supplies `PORT`. The API verifies the restricted database role and RLS before listening.

| Render setting | Value |
| --- | --- |
| `APP_DATABASE_URL` | Restricted runtime URL from step 3 |
| `WEB_ORIGIN` | Set the exact Netlify origin from step 2 in `render.yaml` before deploying or forking. Render syncs this public value from GitHub. |
| `ALLOW_PREVIEW_WITHOUT_SMTP` | Use `true` only for a preview without email, otherwise use `false` |
| `SMTP_URL` | Authenticated SMTP over TLS with an allowed port |
| `MAIL_FROM` | Address verified by the mail provider |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional pair for Google sign-in |
| `PAYMENT_WEBHOOK_SECRET` | Optional secret for a configured payment integration |

A normal production deployment requires live mail settings at startup. For a preview, explicitly set `ALLOW_PREVIEW_WITHOUT_SMTP=true` and leave both mail values empty. This disables email recovery and refuses reset requests before generating any tokens. To restore recovery, configure both mail settings, set the flag to `false` and redeploy. [Render Free blocks SMTP ports 25, 465 and 587](https://render.com/docs/free). An example of an alternative is [Resend SMTP](https://resend.com/docs/send-with-smtp) with `smtps://resend:<url-encoded-api-key>@smtp.resend.com:2465`. Check sender verification and free allowances with your provider. Do not use placeholder credentials or enable live payments for a demo.

Copy the actual Render HTTPS service address as `API_ORIGIN`. Open `<API_ORIGIN>/api/health` to check liveness. A healthy process returns `{"status":"ok"}`. This lightweight probe does not wake an idle database. Verify a database-backed request separately.

## 5. Deploy Next.js

Connect the Netlify project to the same repository, select `main` as the production branch, leave **Base directory** empty at the repository root and set **Package directory** to `frontend`. The [monorepo configuration](https://docs.netlify.com/build/configure-builds/monorepos/) in `netlify.toml` uses `npm run build -w @serviceapp/web` and publishes `frontend/.next` with the [Next.js runtime](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/).

Set `API_ORIGIN` to the Render origin without `/api`. Set `SITE_URL` to the exact same value as Render's `WEB_ORIGIN`. Make both available to builds and server functions. Trigger a production deploy after any origin change. The browser uses same-origin `/api/*` requests. The app rejects writes from other origins, including unconfigured preview domains. Keep production services separate from PR previews.

If you enable Google sign-in, set the OAuth redirect URI to `<SITE_URL>/api/auth/google/callback`. A later domain change requires updating Netlify, Render and the Google redirect together. Verify ownership and existing DNS usage before any such change.

## 6. Verify and update

- Open `<SITE_URL>/api/health` and `<SITE_URL>/api/auth/options` through Netlify. Check the public marketplace, create a test account, refresh a protected page, log out and test password recovery with a mailbox you control if SMTP is enabled.
- An origin error usually means the browser URL and `WEB_ORIGIN` differ. Fix the exact URL and redeploy. Keep the origin check enabled.
- For frontend-only changes run the following from the root after testing. Review staged files first.

```sh
git add -- frontend/
git diff --cached --stat
git commit -m "Update frontend"
git push origin main
```

[Render build filters](https://render.com/docs/blueprint-spec) skip frontend-only pushes. The [Netlify ignore command](https://docs.netlify.com/build/configure-builds/ignore-builds/) skips backend-only pushes. Changing a shared root manifest or lockfile rebuilds both. Backend-only changes use the same commands with `backend/`. Include any changed shared dependency files.

For database changes, back up the database and review the migrations first. Run `npm run db:neon` on the reviewed revision before releasing dependent code. Use backward-compatible migrations or pause automatic deploys during coordination. Database migrations remain a separate operator step. Never run reset, db push, or the local Compose role setup against the hosted database. Roll back a faulty web or API release to a compatible prior deploy and repair database changes with a forward migration.
