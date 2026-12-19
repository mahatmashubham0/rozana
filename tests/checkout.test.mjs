import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createApi } from '../backend/dist/main.js';
import { Database } from '../backend/dist/db/services/database.service.js';
if (
  process.env.NODE_ENV !== 'test' ||
  !process.env.APP_DATABASE_URL?.includes('/auth_test?host=/tmp/raz-auth.')
)
  throw Error('Use the test harness.');
test('Marketplace publishing, media, connection, favourites, subscription approval and RLS', async () => {
  const app = await createApi();
  await app.listen(0, '127.0.0.1');
  try {
    const base = (await app.getUrl()) + '/api/';
    async function account(role, phone) {
      let cookie = '';
      const request = async (
        path,
        body,
        status = 200,
        method = body ? 'POST' : 'GET',
      ) => {
        const form = body instanceof FormData;
        const res = await fetch(base + path, {
          method,
          headers: {
            origin: process.env.WEB_ORIGIN,
            cookie,
            ...(form ? {} : { 'content-type': 'application/json' }),
          },
          body: form ? body : body ? JSON.stringify(body) : undefined,
        });
        if (res.headers.getSetCookie().length)
          cookie = res.headers
            .getSetCookie()
            .map((c) => c.split(';')[0])
            .join('; ');
        const data = res.headers.get('content-type')?.startsWith('image')
          ? await res.arrayBuffer()
          : await res.json();
        assert.equal(
          res.status,
          status,
          path + ' ' + JSON.stringify(data).slice(0, 220),
        );
        return data;
      };
      await request(
        'auth/register',
        {
          role,
          email: randomUUID() + '@example.org',
          password: 'a long test password',
          name: 'Test Person',
        },
        201,
      );
      await request(
        'onboarding/' + role.toLowerCase(),
        {
          name: 'Test Person',
          phone,
          address: 'Lake Road 18',
          city: 'Indore',
          ...(role === 'VENDOR'
            ? { businessName: 'Maple Kitchen', serviceType: 'TIFFIN' }
            : {}),
        },
        201,
      );
      return request;
    }
    const seller = await account('VENDOR', '8860000081'),
      buyer = await account('CUSTOMER', '8860000082'),
      other = await account('CUSTOMER', '8860000083');
    const tenantId = (await seller('auth/me')).workspaces[0].id;
    const root = 'vendors/' + tenantId + '/',
      settings = root + 'marketplace';
    await buyer(settings, null, 403);
    const p = await seller(
      root + 'plans',
      {
        name: 'Weekly lunch',
        cadence: 'WEEKLY',
        pricing: 'PREPAID_UNITS',
        billingFrequency: 'ONE_TIME',
        price: 700,
        includedUnits: 7,
        validityDays: 7,
        deliveryDays: [1, 2, 3, 4, 5, 6, 7],
        mealPreference: 'VEG',
        items: [{ slotName: 'Lunch', quantity: 1, unitRate: 100 }],
      },
      201,
    );
    const editor = await seller(settings);
    const place = editor.areas.find((a) => a.slug === 'vijay-nagar');
    const form = new FormData();
    form.append(
      'photo',
      new Blob([await readFile('frontend/public/market/tiffin.webp')], {
        type: 'image/webp',
      }),
      'cover.webp',
    );
    const asset = await seller(settings + '/images', form, 201);
    const photo = 'public/images/' + asset.id;
    await buyer(photo, null, 404);
    const profile = {
      slug: 'maple-kitchen',
      name: 'Maple Kitchen',
      description: 'Fresh handmade lunch every day.',
      hours: '08:00–20:00',
      skip: 'By 8 am',
      pause: 'By request',
      renewal: 'Manual',
      accepting: true,
      cuisines: 'Gujarati',
      paymentOptions: ['UPI'],
      localityId: place.id,
      areas: [place.id],
      latitude: place.latitude,
      longitude: place.longitude,
      radiusMeters: 3000,
      plans: [{ id: p.id, product: 'Lunch box' }],
      gallery: [],
      cover: asset.id,
      menuIds: [],
      faqs: [],
      approved: true,
    };
    await seller(
      settings,
      { ...profile, areas: [editor.areas.find((a) => a.slug === 'vesu').id] },
      400,
      'PUT',
    );
    await seller(settings, { ...profile, logo: randomUUID() }, 400, 'PUT');
    const result = await seller(settings, profile, 200, 'PUT');
    const path = 'public/vendors' + result.path;
    const store = await buyer(path);
    const pages = await buyer('public/pages');
    assert.ok(pages.items.some((i) => i.slug === profile.slug));
    assert.deepEqual(Object.keys(pages.items[0]).sort(), [
      'area',
      'category',
      'city',
      'slug',
    ]);
    assert.ok(
      (await buyer('public/places?category=tiffin')).some(
        (p) => p.area === 'vijay-nagar',
      ),
    );
    assert.equal(
      (
        await buyer(
          'public/vendors?category=tiffin&serviceCity=indore&organic=1',
        )
      ).total,
      1,
    );
    await buyer(
      'public/vendors?serviceCity=indore&city=indore&area=vijay-nagar',
      null,
      400,
    );
    await buyer('public/pages?after=../bad', null, 400);
    await buyer('marketplace/outcomes/' + tenantId, null, 403);
    assert.equal(store.offers.length, 1);
    assert.ok((await buyer(photo)).byteLength);
    const fav = 'marketplace/favorites/' + profile.slug;
    await buyer(fav, {}, 200, 'PUT');
    await buyer(fav, {}, 200, 'PUT');
    assert.deepEqual(await buyer('marketplace/favorites'), [profile.slug]);
    assert.deepEqual(await other('marketplace/favorites'), []);
    const url = 'marketplace/' + profile.slug;
    await buyer(url + '/join', {}, 201);
    await buyer(url + '/join', {}, 409);
    const date = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const b = {
      address: '19 Lake Road, Indore',
      payment: 'UPI',
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      planId: p.id,
      price: '700',
      city: 'indore',
      area: 'vijay-nagar',
      startDate: date,
      revision: store.revision,
      confirmed: true,
    };
    const submit = url + '/requests';
    await buyer(submit, { ...b, price: '70' }, 409);
    await buyer(submit, { ...b, area: 'vesu', city: 'surat' }, 400);
    const r = await buyer(submit, b, 201);
    await buyer(submit, b, 409);
    const decision = settings + '/requests/' + r.id;
    const approve = { decision: 'APPROVE' };
    await buyer(decision, approve, 403);
    await seller(decision, approve, 409);
    assert.equal((await seller(settings + '/requests')).length, 1);
    const join = (await seller(root + 'customers/requests')).items[0];
    await seller(
      root + 'customers/requests/' + join.id + '/approve',
      { create: true },
      200,
      'PATCH',
    );
    const approved = await seller(decision, approve, 201);
    assert.ok(approved.subscriptionId);
    const outcomes = await buyer('marketplace/outcomes/' + tenantId);
    assert.deepEqual(outcomes, { subscriptions: [], payments: [] });
    await other('marketplace/outcomes/' + tenantId, null, 403);
    await seller(decision, approve, 404);
    assert.equal((await buyer('marketplace/requests'))[0].status, 'APPROVED');
    assert.deepEqual(await other('marketplace/requests'), []);
    const rejected = await other(submit, b, 201);
    await seller(
      settings + '/requests/' + rejected.id,
      { decision: 'REJECT' },
      201,
    );
    assert.equal((await other('marketplace/requests'))[0].status, 'REJECTED');
    const resubmitted = await other(submit, b, 201);
    const pending = (await seller(root + 'customers/requests')).items[0];
    await seller(
      root + 'customers/requests/' + pending.id + '/reject',
      {},
      200,
      'PATCH',
    );
    const closed = (await other('marketplace/requests')).find(
      (row) => row.id === resubmitted.id,
    );
    assert.equal(closed.status, 'REJECTED');
    await other(url + '/join', {}, 201);
    await other(url + '/join', {}, 409);
    await buyer(fav, null, 200, 'DELETE');
    const plan = root + 'plans/' + p.id;
    await seller(plan + '/archive', {}, 200, 'PATCH');
    await buyer(path, null, 404);
    await buyer(photo, null, 404);
    await seller(plan + '/restore', {}, 200, 'PATCH');
    await buyer(photo, null, 404);
    await seller(settings, profile, 200, 'PUT');
    assert.ok((await buyer(photo)).byteLength);
    await seller(settings, null, 200, 'DELETE');
    assert.deepEqual((await buyer('public/pages')).items, []);
    assert.deepEqual(await buyer('public/places?category=tiffin'), []);
    await buyer(path, null, 404);
    await buyer(photo, null, 404);
    const db = app.get(Database);
    assert.equal(await db.storefront.count(), 0);
    assert.equal(await db.marketRequest.count(), 0);
    assert.equal(await db.storeFavorite.count(), 0);
  } finally {
    await app.close();
  }
});
