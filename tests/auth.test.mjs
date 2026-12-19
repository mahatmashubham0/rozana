import {checkShops} from './storefront-fixtures.mjs'
import { checkDirectory } from './marketplace.mjs';
import { exerciseAccounts } from './accounts.mjs';
import { exerciseCrm } from './crm.mjs';
import { exerciseSubscriptions } from './subscriptions.mjs';
import sharp from 'sharp';
import { execFileSync } from 'node:child_process';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createApi } from '../backend/dist/main.js';
import { GoogleLogin } from '../backend/dist/auth/services/google.service.js';
import { digest } from '../backend/dist/auth/services/sessions.service.js';
import { Database } from '../backend/dist/db/services/database.service.js';

if (
  process.env.NODE_ENV !== 'test' ||
  !process.env.APP_DATABASE_URL?.includes('/auth_test?host=/tmp/raz-auth.')
)
  throw Error('Run through tests/check-auth.sh');
const app = await createApi();
before(async () => {
  await app.listen(0, '127.0.0.1');
});
after(async () => app.close());

function browser() {
  const jar = new Map();
  async function request(
    path,
    body,
    status = 200,
    method = body ? 'POST' : 'GET',
    origin = process.env.WEB_ORIGIN,
  ) {
    const response = await fetch((await app.getUrl()) + '/api/' + path, {
      method,
      redirect: 'manual',
      headers: {
        cookie: [...jar].map(([k, v]) => k + '=' + v).join('; '),
        origin,
        'content-type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const value of response.headers.getSetCookie()) {
      assert.match(value, /HttpOnly/);
      assert.match(value, /SameSite=Lax/);
      const [name, token] = value.split(';')[0].split('=');
      if (token) jar.set(name, token);
      else jar.delete(name);
    }
    const raw = await response.text();
    assert.ok(
      [status].flat().includes(response.status),
      response.status + ' ' + path + ' ' + raw.slice(0, 200),
    );
    return response.status === 302
      ? new URL(response.headers.get('location'))
      : raw
        ? JSON.parse(raw)
        : null;
  }
  return { request, jar };
}
test('health check is public, uncached and exposes only liveness', async () => {
  const response = await fetch((await app.getUrl()) + '/api/health');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

const password = 'twelve-characters-long';
const vendor = {
  name: 'Vendor One',
  phone: '9876543210',
  address: '10 Test Road',
  city: 'Surat',
  businessName: 'Sunrise Kitchen',
  serviceType: 'TIFFIN',
};
const customer = {
  name: 'Anita',
  phone: '9876543211',
  address: '12 Test Road',
  city: 'Surat',
};
const signup = (role) => ({
  role,
  name: 'Test User',
  email: randomUUID() + '@example.org',
  password,
});
const login = ({ email, password }) => ({ email, password });

test('Guest catalog, directory lookup, distance and public field isolation', () =>
  checkDirectory(browser().request));

test('Storefront approval, isolation, geo radius, price ordering, filters and archive',()=>checkShops(browser().request))

test('API documentation, input validation and origin checks', async () => {
  const { request } = browser();
  const spec = await request('docs-json');
  assert.ok(spec.paths['/api/vendors/{tenantId}/customers'].post);
  assert.ok(spec.paths['/api/vendors/{tenantId}/customers/{id}/history'].get);
  assert.ok(spec.paths['/api/auth/login']);
  for (const path of [
    'dashboard',
    'revenue',
    'profile',
    'settings',
    'notifications/read',
  ])
    assert.ok(spec.paths['/api/vendors/{tenantId}/' + path]);
  await request('auth/register', { ...signup('CUSTOMER'), role: 'OWNER' }, 400);
  await request('auth/register', { ...signup('VENDOR'), password: '123' }, 400);
  await request(
    'auth/login',
    login(signup('VENDOR')),
    403,
    'POST',
    'https://wrong.example',
  );
  await request('auth/me', null, 401);
});

test('Owner onboarding, only Tiffin enabled, RLS isolation and multiple pending connections', async (t) => {
  const a = browser(),
    b = browser(),
    c = browser();
  const codes = [],
    ids = [];
  for (const client of [a, b]) {
    const input = signup('VENDOR');
    await client.request('auth/register', input, 201);
    assert.equal(
      (await client.request('auth/me')).redirect,
      '/onboarding/vendor',
    );
    await client.request('onboarding/customer', customer, 409);
    for (const serviceType of ['MILK', 'RO_WATER'])
      await client.request(
        'onboarding/vendor',
        { ...vendor, serviceType },
        400,
      );
    await client.request('onboarding/vendor', vendor, 201);
    await client.request('onboarding/vendor', vendor, 409);
    const me = await client.request('auth/me');
    assert.equal(me.workspaces.length, 1);
    const id = me.workspaces[0].id;
    assert.equal(me.redirect, '/vendor?tenant=' + id);
    const profile = await client.request('onboarding/vendor/' + id);
    assert.equal(profile.role, 'OWNER');
    codes.push(profile.joinCode);
    ids.push(id);
  }
  await a.request('onboarding/vendor/' + ids[1], null, 403);
  await b.request('onboarding/vendor/' + ids[0], null, 403);
  const db = app.get(Database);
  const user = (await a.request('auth/me')).user.id;
  assert.equal(await db.tenant.count(), 0);
  assert.equal(await db.scoped(user, (tx) => tx.tenant.count(), ids[1]), 0);
  assert.equal(await db.scoped(user, (tx) => tx.tenant.count(), ids[0]), 1);
  assert.equal(await db.tenant.count(), 0);
  const input = signup('CUSTOMER');
  await c.request('auth/register', input, 201);
  await c.request(
    'auth/register',
    { ...input, email: input.email.toUpperCase() },
    409,
  );
  await c.request('onboarding/vendor', vendor, 409);
  await c.request('onboarding/customer', customer, 201);
  assert.equal((await c.request('onboarding/customer')).customerCity, 'Surat');
  await c.request('onboarding/connections', { joinCode: 'BADCODE' }, 400);
  for (const joinCode of [...codes, codes[0]])
    await c.request('onboarding/connections', { joinCode }, 201);
  const me = await c.request('auth/me');
  assert.equal(me.redirect, '/customer');
  assert.equal(me.workspaces.length, 2);
  assert.ok(me.workspaces.every((w) => w.status === 'PENDING'));
  await c.request('onboarding/vendor/' + ids[0], null, 403);
  await t.test(
    'Dashboard isolation, real pending requests and a private inbox',
    async () => {
      const path = 'vendors/' + ids[0] + '/';
      await browser().request(path + 'dashboard', null, 401);
      for (const client of [b, c]) {
        await client.request(path + 'dashboard', null, 403);
        await client.request(path + 'revenue', null, 403);
        await client.request(path + 'notifications/read', {}, 403, 'PATCH');
      }
      const d = await a.request(path + 'dashboard');
      assert.equal(d.unread, 1);
      assert.equal(d.notifications.length, 1);
      assert.equal(d.requests.joins, 1);
      assert.equal(d.inviteUrl, process.env.WEB_ORIGIN + '/join/' + codes[0]);
      assert.equal(d.customers.total, 0);
      assert.equal(d.todayStats.scheduled, 0);
      assert.ok(Object.values(d.finance).every((v) => Number(v) === 0));
      assert.equal(d.chart.series.length, 7);
      assert.equal(
        (await a.request(path + 'notifications/read', {}, 200, 'PATCH')).count,
        1,
      );
      assert.equal((await a.request(path + 'dashboard')).unread, 0);
      assert.equal(
        (await b.request('vendors/' + ids[1] + '/dashboard')).unread,
        1,
      );
      for (const q of [
        'from=2026-03-01',
        'from=2025-02-29&to=2025-03-01',
        'from=2024-01-01&to=2025-12-31',
        'from=2099-01-01&to=2099-01-02',
      ])
        await a.request(path + 'revenue?' + q, null, 400);
    },
  );
  const path = 'vendors/' + ids[0] + '/';
  const info = {
    ...vendor,
    email: 'owner@example.org',
    businessName: 'Updated name',
    gstNumber: '24ABCDE1234F1Z1',
    upiId: 'shop@bank',
  };
  const settings = {
    timezone: 'Asia/Kolkata',
    skipMode: 'LOCAL_CLOCK',
    clockMinute: 600,
    daysBefore: 0,
    dinnerCutoff: 960,
    expiryNoticeDays: 5,
    leavePolicy: 'APPROVAL_REQUIRED',
    maxLeaveDays: 7,
    extensionRule: 'PER_LEAVE_DAY',
    extensionLimitDays: 20,
  };
  await t.test(
    'Owner profile, logo, rules, validation and stable vendor code',
    async () => {
      await b.request(path + 'profile', info, 403, 'PUT');
      await a.request(
        path + 'profile',
        { ...info, logo: 'data:image/png;base64,AAAA' },
        400,
        'PUT',
      );
      await a.request(
        path + 'profile',
        { ...info, joinCode: 'FORGED' },
        400,
        'PUT',
      );
      const logo =
        'data:image/png;base64,' +
        (
          await sharp({
            create: { width: 2, height: 2, channels: 3, background: 'teal' },
          })
            .png()
            .toBuffer()
        ).toString('base64');
      await a.request(path + 'profile', { ...info, logo }, 200, 'PUT');
      const saved = await a.request(path + 'profile', info, 200, 'PUT');
      assert.match(saved.logo, /^data:image\/webp/);
      assert.equal(saved.joinCode, codes[0]);
      assert.equal(saved.businessName, info.businessName);
      assert.equal(
        (await a.request(path + 'profile', { ...info, logo: null }, 200, 'PUT'))
          .logo,
        null,
      );
      for (const bad of [
        { skipMode: 'DISABLED' },
        { timezone: 'Unknown' },
        { leavePolicy: 'DISABLED' },
        { dinnerCutoff: 1440 },
        { daysBefore: null },
      ])
        await a.request(path + 'settings', { ...settings, ...bad }, 400, 'PUT');
      await a.request(path + 'settings', settings, 200, 'PUT');
      const d = await a.request(path + 'dashboard');
      assert.equal(d.policy.dinnerCutoff, 960);
      assert.equal(d.activity[0].label, 'Meal policies updated');
    },
  );
  await t.test(
    'Real aggregates, per-customer dues, expiry window, read-only manager and RLS',
    async () => {
      const manager = (await b.request('auth/me')).user.id;
      execFileSync('psql', [
        '-X',
        '-v',
        'ON_ERROR_STOP=1',
        '-d',
        'auth_test',
        '-v',
        'tenant=' + ids[0],
        '-v',
        'manager=' + manager,
        '-f',
        'tests/vendor-fixtures.sql',
      ]);
      const d = await b.request(path + 'dashboard');
      assert.equal(d.role, 'MANAGER');
      assert.equal(d.notifications.length, 0);
      assert.deepEqual(d.customers, {
        total: 3,
        active: 1,
        inactive: 1,
        vacation: 1,
      });
      assert.deepEqual(d.todayStats, {
        scheduled: 3,
        completed: 1,
        pending: 2,
        breakfast: 1,
        lunch: 2,
        dinner: 3,
      });
      assert.equal(d.requests.expiring, 1);
      assert.equal(Number(d.finance.received), 5000);
      assert.equal(Number(d.finance.revenue), 3000);
      assert.equal(Number(d.finance.outstanding), 2700);
      assert.equal(
        (await b.request('vendors/' + ids[1] + '/dashboard')).customers.total,
        0,
      );
      const period = await b.request(
        path + 'revenue?from=' + d.today + '&to=' + d.today,
      );
      assert.equal(period.series.length, 1);
      assert.equal(Number(period.series[0].payments), 5000);
      assert.equal(Number(period.series[0].revenue), 3000);
      await b.request(path + 'profile', info, 403, 'PUT');
      await b.request(path + 'settings', settings, 403, 'PUT');
      await db.scoped(
        manager,
        async (tx) => {
          assert.equal(
            (await tx.tenant.updateMany({ data: { city: 'Denied' } })).count,
            0,
          );
          assert.equal(
            (
              await tx.tenantPolicy.updateMany({
                data: { expiryNoticeDays: 1 },
              })
            ).count,
            0,
          );
          assert.equal(await tx.notification.count(), 0);
        },
        ids[0],
      );
    },
  );
  await exerciseCrm(t, { a, b, c, db, user, ids, codes, customer, browser });
  await exerciseSubscriptions(t, { a, b, c, db, user, ids, customer, browser });
  await exerciseAccounts(t, { app, a, b, c, ids });
});

test('Login, token rotation, remote session revocation and logout', async () => {
  const a = browser(),
    b = browser(),
    replay = browser();
  const input = signup('CUSTOMER');
  await a.request('auth/register', input, 201);
  await b.request(
    'auth/login',
    { email: input.email, password: 'incorrect' },
    401,
  );
  await b.request('auth/login', login(input));
  const db = app.get(Database);
  await db.session.update({
    where: { accessHash: digest(a.jar.get('access')) },
    data: { accessExpiresAt: new Date(0) },
  });
  await a.request('auth/me', null, 401);
  const previous = a.jar.get('refresh');
  replay.jar.set('refresh', previous);
  replay.jar.set('access', a.jar.get('access'));
  await a.request('auth/refresh', {}, 204);
  assert.notEqual(a.jar.get('refresh'), previous);
  await replay.request('auth/refresh', {}, 401);
  await replay.request('auth/me', null, 401);
  const list = await a.request('auth/sessions');
  const outsider = browser();
  await outsider.request('auth/login', login(input));
  const left = browser(),
    right = browser();
  left.jar.set('refresh', outsider.jar.get('refresh'));
  right.jar.set('refresh', outsider.jar.get('refresh'));
  const tryRotation = (client) =>
    app.getUrl().then((url) =>
      fetch(url + '/api/auth/refresh', {
        method: 'POST',
        headers: {
          origin: process.env.WEB_ORIGIN,
          cookie: 'refresh=' + client.jar.get('refresh'),
        },
      }),
    );
  const attempts = await Promise.all([tryRotation(left), tryRotation(right)]);
  assert.deepEqual(attempts.map((a) => a.status).sort(), [204, 401]);
  assert.equal(list.length, 2);
  assert.ok(list.every((s) => !s.tokenHash && !s.accessHash));
  await a.request(
    'auth/sessions/' + list.find((s) => !s.current).id,
    null,
    204,
    'DELETE',
  );
  await b.request('auth/me', null, 401);
  await a.request('auth/logout', {}, 204);
  assert.equal(a.jar.size, 0);
  await a.request('auth/me', null, 401);
});

test('Reset is private, single-use and revokes all sessions', async () => {
  const a = browser(),
    b = browser(),
    input = signup('CUSTOMER');
  await a.request('auth/register', input, 201);
  await b.request('auth/login', login(input));
  const unknown = await b.request(
    'auth/forgot-password',
    { email: 'unknown@example.org' },
    202,
  );
  assert.deepEqual(
    await a.request('auth/forgot-password', { email: input.email }, 202),
    unknown,
  );
  let token;
  for (let i = 0; i < 60 && !token; i++) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    const text = await readFile(
      join(process.env.MAIL_DIR, digest(input.email) + '.txt'),
      'utf8',
    ).catch(() => '');
    token = text.match(/#token=([\w-]+)/)?.[1];
  }
  assert.ok(token);
  const data = { token, password: 'a replacement passphrase' };
  await b.request('auth/reset-password', data, 204);
  await a.request('auth/reset-password', data, 400);
  await a.request('auth/me', null, 401);
  await b.request('auth/refresh', {}, 401);
  await a.request('auth/login', login(input), 401);
  await a.request('auth/login', {
    email: input.email,
    password: data.password,
  });
});

test('Google redirect, state, nonce, registration and repeat login with a stubbed Google boundary', async () => {
  const google = app.get(GoogleLogin);
  const a = browser();
  let url = await a.request('auth/google?role=VENDOR', null, 302);
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(
    (
      await a.request('auth/google/callback?code=test&state=wrong', null, 302)
    ).searchParams.get('error'),
    'google',
  );
  const email = 'test.google@example.org';
  google.client.getToken = async ({ codeVerifier }) => {
    assert.ok(codeVerifier);
    return { tokens: { id_token: 'stub' } };
  };
  let bad = true;
  google.client.verifyIdToken = async () => ({
    getPayload: () => ({
      email,
      email_verified: true,
      sub: 'google-id',
      nonce: bad ? 'bad' : url.searchParams.get('nonce'),
    }),
  });
  const callback = () =>
    a.request(
      'auth/google/callback?code=test&state=' + url.searchParams.get('state'),
      null,
      302,
    );
  url = await a.request('auth/google?role=VENDOR', null, 302);
  assert.equal((await callback()).searchParams.get('error'), 'google');
  bad = false;
  for (const path of ['auth/google?role=VENDOR', 'auth/google']) {
    url = await a.request(path, null, 302);
    assert.equal((await callback()).pathname, '/continue');
    assert.equal((await a.request('auth/me')).user.email, email);
    await a.request('auth/logout', {}, 204);
  }
});
