import { careChecks } from './care.mjs';
import { billingChecks } from './billing.mjs';
import { dispatchChecks } from './dispatch.mjs';
import assert from 'node:assert/strict';
import { randomUUID, createHmac } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { TenantAccess } from '../backend/dist/db/services/tenant-access.service.js';

export async function exerciseAccounts(t, { app, a, b, c, ids }) {
  const tenant = ids[1],
    v = 'vendors/' + tenant + '/',
    portal = 'customer/workspaces/' + tenant + '/';
  const access = app.get(TenantAccess),
    original = access.today;
  const today = (await b.request(v + 'dashboard')).today;
  const day = (i) =>
    new Date(Date.parse(today) + i * 86400000).toISOString().slice(0, 10);
  let clock = 0,
    sequence = 0;
  access.today = () => day(clock);
  const post = (path, data = {}, status = 201) =>
    b.request(v + path, data, status);
  const read = (id) => b.request(v + 'accounts/' + id);
  const own = (id) => c.request(portal + 'accounts/' + id);
  const plan = (creditPolicy = {}, overrides = {}) =>
    post('plans', {
      name: 'Lunch and dinner ' + ++sequence,
      cadence: 'MONTHLY',
      price: 3300,
      pricing: 'PREPAID_UNITS',
      billingFrequency: 'ONE_TIME',
      items: ['Lunch', 'Dinner'].map((slotName) => ({
        slotName,
        quantity: 1,
        unitRate: 55,
      })),
      creditPolicy,
      ...overrides,
    });
  const customer = async () =>
    (
      await post('customers', {
        mode: 'NEW',
        name: 'Subscription ' + ++sequence,
        phone: String(7650000000 + sequence),
        status: 'ACTIVE',
        defaultQuantity: 1,
      })
    ).id;
  const assign = async (p, customerId, options = {}) =>
    (
      await post('subscriptions', {
        customerId: customerId ?? (await customer()),
        planId: p.id,
        startDate: today,
        ...options,
      })
    ).id;
  const receipt = (amountPaise, method = 'UPI') => ({
    amountPaise,
    method,
    reference: randomUUID().toUpperCase(),
    operationKey: randomUUID(),
  });
  const pay = async (id, amount) => {
    const dto = receipt(amount);
    const url = 'accounts/' + id + '/payments';
    const row = await post(url, dto);
    assert.equal((await post(url, dto)).id, row.id);
    const path = 'installments/' + row.id + '/verify';
    const result = await post(path, { successful: true });
    assert.equal(
      (await post(path, { successful: true })).paymentId,
      result.paymentId,
    );
    return result.paymentId;
  };
  const deliver = (o, data = {}, status = 201) =>
    post(
      'occurrences/' + o.id + '/confirm',
      { operationKey: randomUUID(), status: 'DELIVERED', ...data },
      status,
    );
  const linked = (await b.request(v + 'customers?q=9876543211')).items[0].id;
  let full, partial, otp;
  try {
    await t.test(
      'A • automatic 60 meals, full receipt and 60 distinct delivery confirmations',
      async () => {
        clock = 0;
        const p = await plan({ extraLimit: 5, extraPricePaise: 5500 });
        assert.equal(p.includedUnits, '60');
        full = await assign(p);
        await pay(full, 330000);
        const initial = await read(full);
        assert.equal(initial.units.reserved, 60);
        assert.equal(initial.money.outstandingPaise, '0');
        for (const [i, o] of initial.upcoming.entries()) {
          clock = Math.floor(i / 2);
          const operationKey = randomUUID();
          await deliver(o, { operationKey });
          if (i === 0) {
            await deliver(o, { operationKey });
            await deliver(o, {}, 409);
          }
        }
        const result = await read(full);
        assert.equal(result.units.remaining, 0);
        assert.equal(result.units.consumed, 60);
        assert.equal(
          result.ledger.filter((x) => x.kind === 'CONSUME').length,
          60,
        );
      },
    );
    await t.test(
      'D/E • overdraft price, approval, hard cap and owner exception',
      async () => {
        clock = 29;
        await post('subscriptions/' + full + '/extend', { days: 4 }, 200);
        const upcoming = (await read(full)).upcoming;
        clock = 30;
        await deliver(upcoming[0], { quantity: 3 }, 409);
        await deliver(upcoming[0], { quantity: 3, approveExtra: true });
        const three = await read(full);
        assert.equal(three.units.remaining, -3);
        assert.equal(three.money.outstandingPaise, '16500');
        await deliver(upcoming[1], { quantity: 2, approveExtra: true });
        clock = 31;
        await deliver(upcoming[2], { approveExtra: true }, 409);
        assert.equal((await read(full)).money.outstandingPaise, '27500');
        await deliver(upcoming[2], {
          approveExtra: true,
          overrideLimit: true,
          reason: 'One exceptional meal',
        });
        assert.equal((await read(full)).units.remaining, -6);
      },
    );
    await t.test(
      'B/C • verified partial, minimum advance, explicit approval, installments and refunds',
      async () => {
        clock = 0;
        partial = await assign(
          await plan({
            approvePartial: true,
            minimumPaise: 150000,
            requireOtp: true,
          }),
          linked,
        );
        const path = 'accounts/' + partial;
        const first = receipt(150000);
        const reported = await c.request(
          portal + path + '/payments',
          first,
          201,
        );
        assert.equal((await own(partial)).money.paidPaise, '0');
        await post(path + '/approve', {}, 400);
        await c.request(
          v + 'installments/' + reported.id + '/verify',
          { successful: true },
          403,
        );
        await post('installments/' + reported.id + '/verify', {
          successful: true,
        });
        assert.equal((await own(partial)).units.granted, 0);
        await post(path + '/approve');
        await post(path + '/approve');
        const result = await own(partial);
        assert.equal(result.units.granted, 60);
        assert.equal(result.money.outstandingPaise, '180000');
        const duplicate = await post(path + '/payments', {
          ...first,
          operationKey: randomUUID(),
        });
        await post(
          'installments/' + duplicate.id + '/verify',
          { successful: true },
          409,
        );
        await post('installments/' + duplicate.id + '/verify', {
          successful: false,
        });
        await pay(partial, 100000);
        assert.equal((await read(partial)).money.outstandingPaise, '80000');
        const third = await pay(partial, 80000);
        const final = await own(partial);
        assert.equal(final.money.outstandingPaise, '0');
        assert.equal(final.ledger.filter((e) => e.kind === 'GRANT').length, 1);
        const refund = (amountPaise) => ({
          amountPaise,
          operationKey: randomUUID(),
          reason: 'Confirmed return',
        });
        const refundPath = 'payments/' + third + '/refunds';
        const one = refund(10000);
        await post(refundPath, one);
        await post(refundPath, one);
        assert.equal(
          (await own(partial)).payments[0].status,
          'PARTIALLY_REFUNDED',
        );
        await post(refundPath, refund(70001), 400);
        await post(refundPath, refund(70000));
        assert.equal((await own(partial)).payments[0].status, 'REFUNDED');
        await post(path + '/adjust', {
          operationKey: randomUUID(),
          amount: -80000,
          kind: 'MONEY',
          reason: 'Customer concession',
        });
        assert.equal((await own(partial)).money.outstandingPaise, '0');
      },
    );
    await t.test(
      'H • self-service pause/resume, skip, failure, OTP and competing confirmations',
      async () => {
        clock = 0;
        for (const action of ['pause', 'resume']) {
          await c.request(
            portal + 'accounts/' + partial + '/' + action,
            { operationKey: randomUUID() },
            201,
          );
          assert.equal(
            (await own(partial)).units.reserved,
            action === 'pause' ? 0 : 60,
          );
        }
        await b.request(
          v + 'settings',
          {
            timezone: 'Asia/Kolkata',
            expiryNoticeDays: 7,
            skipMode: 'LOCAL_CLOCK',
            clockMinute: 1,
            daysBefore: 0,
            leavePolicy: 'APPROVAL_REQUIRED',
            leaveNoticeHours: 0,
            maxLeaveDays: 5,
            extensionRule: 'NONE',
          },
          200,
          'PUT',
        );
        await c.request(
          portal + 'subscriptions/' + partial + '/skip',
          { date: day(1) },
          201,
        );
        const [first, second] = (await own(partial)).upcoming;
        await deliver(first, { status: 'FAILED' });
        assert.equal((await own(partial)).units.remaining, 60);
        await deliver(second, {}, 403);
        otp = second.otp;
        const both = await Promise.all([
          deliver(second, { otp }, [201, 409]),
          deliver(second, { otp }, [201, 409]),
        ]);
        assert.equal(both.filter((r) => r.status === 'DELIVERED').length, 1);
        assert.equal((await own(partial)).units.remaining, 59);
      },
    );
    await t.test(
      'F • 56 of 60 used, ₹220 adjustment once, unchanged purchase snapshot',
      async () => {
        clock = 0;
        const p = await plan();
        const id = await assign(p);
        await pay(id, 330000);
        const rows = (await read(id)).upcoming;
        for (const [i, o] of rows.slice(0, 56).entries()) {
          clock = Math.floor(i / 2);
          await deliver(o);
        }
        clock = 30;
        assert.equal((await read(id)).renewal.discountPaise, '22000');
        const next = await post('subscriptions/' + id + '/renew', {});
        const state = await read(next.id);
        assert.equal(state.money.outstandingPaise, '308000');
        assert.equal(state.units.granted, 60);
        assert.equal(state.units.carried, 0);
        assert.equal((await read(id)).units.expired, 4);
        await post('subscriptions/' + id + '/renew', {}, 409);
      },
    );
    await t.test(
      'G • grace, limited carry and immutable manual adjustment',
      async () => {
        clock = 0;
        const id = await assign(
          await plan({ graceDays: 10, unused: 'LIMITED', carryLimit: 3 }),
        );
        clock = 31;
        const state = await read(id);
        assert.equal(state.consumeThrough, day(39));
        await deliver(state.upcoming[0]);
        clock = 40;
        await deliver(state.upcoming[1], {}, 409);
        const next = await post('subscriptions/' + id + '/renew', {});
        const x = await read(next.id);
        assert.equal(x.units.carried, 3);
        assert.equal(x.money.outstandingPaise, '330000');
        const adjustment = {
          kind: 'UNITS',
          amount: 2,
          reason: 'Service interruption',
          operationKey: randomUUID(),
        };
        for (let i = 0; i < 2; i++)
          await post('accounts/' + next.id + '/adjust', adjustment);
        assert.equal((await read(next.id)).units.remaining, 65);
      },
    );
    await t.test(
      'I • provision future services only in disposable database, verify litres and cans',
      async () => {
        clock = 0;
        const admin = new PrismaClient({
          datasourceUrl: process.env.DATABASE_URL,
        });
        try {
          for (const [businessTypeCode, unit, quantity] of [
            ['MILK', 'litre', 1.5],
            ['RO_WATER', 'can', 2],
          ]) {
            await admin.businessType.update({
              where: { code: businessTypeCode },
              data: { enabled: true },
            });
            const product = await post('catalog/services', {
              name: 'Fresh ' + unit,
              businessTypeCode,
              unit,
              quantityStep: 0.5,
              baseRate: 55,
            });
            const id = await assign(
              await plan(
                {},
                {
                  businessTypeCode,
                  items: [
                    {
                      serviceId: product.id,
                      slotName: 'Lunch',
                      quantity,
                      unitRate: 55,
                    },
                  ],
                },
              ),
              undefined,
              { businessTypeCode },
            );
            await deliver((await read(id)).upcoming[0]);
            const result = await read(id);
            assert.equal(result.terms.unit, unit);
            assert.equal(result.units.consumed, quantity);
            await admin.businessType.update({
              where: { code: businessTypeCode },
              data: { enabled: false },
            });
          }
        } finally {
          await admin.$disconnect();
        }
      },
    );
    await t.test(
      'J • same customer, two vendors, no cross-account access',
      async () => {
        await a.request(v + 'accounts/' + partial, null, 403);
        await a.request(
          'vendors/' + ids[0] + '/accounts/' + partial,
          null,
          404,
        );
        await c.request(
          'customer/workspaces/' + ids[0] + '/accounts/' + partial,
          null,
          404,
        );
        await c.request(portal + 'accounts/' + full, null, 404);
        await a.request(
          'vendors/' + ids[0] + '/accounts/' + partial + '/approve',
          {},
          404,
        );
        assert.ok(
          (await b.request(v + 'accounts')).some(
            (x) => x.unit === 'meal' && x.consumed >= 60,
          ),
        );
      },
    );
    await t.test(
      'Signed callbacks verify exact amount, reference and freshness, and replay safely',
      async () => {
        clock = 0;
        const x = receipt(12345);
        const pending = await post('accounts/' + partial + '/payments', x);
        const payload = {
          tenantId: tenant,
          vendorUserId: (await b.request('auth/me')).user.id,
          installmentId: pending.id,
          amountPaise: x.amountPaise,
          reference: x.reference,
          currency: 'INR',
          successful: true,
        };
        const callback = async (
          data,
          expected,
          ts = String(Math.floor(Date.now() / 1000)),
          key = process.env.PAYMENT_WEBHOOK_SECRET,
        ) => {
          const body = JSON.stringify(data);
          const signature = createHmac('sha256', key)
            .update(ts + '.' + body)
            .digest('hex');
          const res = await fetch(
            (await app.getUrl()) + '/api/payments/callback',
            {
              method: 'POST',
              headers: {
                'content-type': 'application/json',
                'x-signature': signature,
                'x-timestamp': ts,
              },
              body,
            },
          );
          assert.equal(res.status, expected, await res.text());
        };
        await callback(payload, 401, undefined, 'wrong');
        await callback(payload, 401, '1000000000');
        await callback({ ...payload, amountPaise: 1 }, 400);
        await callback(payload, 200);
        await callback(payload, 200);
        assert.equal((await own(partial)).money.paidPaise, '262345');
      },
    );
    await t.test(
      'A scheduled reservation cannot be displaced by the next slot',
      async () => {
        clock = 0;
        const id = await assign(await plan({}, { includedUnits: 1 }));
        const state = await read(id);
        assert.equal(state.units.reserved, 1);
        assert.equal(state.upcoming[0].reserved, 1);
        assert.equal(state.upcoming[1].reserved, 0);
        await deliver(state.upcoming[1], {}, 409);
        await deliver(state.upcoming[0]);
        assert.equal((await read(id)).units.remaining, 0);
      },
    );
    await t.test(
      'Expiry sync, deferred extras, full carry, expiry without renewal and cancellation',
      async () => {
        clock = 0;
        const one = {
          cadence: 'DAILY',
          price: 55,
          items: [{ slotName: 'Lunch', quantity: 1, unitRate: 55 }],
        };
        const deferred = await assign(
          await plan(
            { billAtRenewal: true, extraLimit: 3, approveExtra: false },
            one,
          ),
        );
        const carry = await assign(await plan({ unused: 'FULL' }, one));
        const expire = await assign(await plan({ unused: 'EXPIRE' }, one));
        const lapse = await assign(await plan({ adjustmentDays: 1 }, one));
        const cancel = await assign(await plan({}, one));
        await deliver((await read(deferred)).upcoming[0], { quantity: 3 });
        assert.equal((await read(deferred)).money.deferredPaise, '11000');
        await post('subscriptions/' + cancel + '/cancel', {}, 200);
        const closed = await read(cancel);
        assert.equal(closed.units.remaining, 0);
        assert.equal(closed.units.reserved, 0);
        clock = 2;
        await post('subscriptions/sync-expired');
        await post('subscriptions/sync-expired');
        const renew = async (id) =>
          read((await post('subscriptions/' + id + '/renew')).id);
        assert.equal((await renew(carry)).units.remaining, 2);
        assert.equal((await renew(expire)).units.remaining, 1);
        assert.equal((await renew(lapse)).money.outstandingPaise, '5500');
        await renew(deferred);
        assert.equal((await read(deferred)).money.outstandingPaise, '16500');
        assert.equal((await read(deferred)).money.deferredPaise, '0');
        assert.equal(
          (await read(expire)).ledger.filter((x) => x.kind === 'EXPIRE').length,
          1,
        );
      },
    );
    await dispatchChecks(t, {
      a,
      b,
      c,
      v,
      post,
      read,
      assign,
      plan,
      day,
      customer,
      setDay: (i) => (clock = i),
    });
    await billingChecks(t, {
      a,
      b,
      c,
      v,
      portal,
      post,
      day,
      customer,
      setDay: (i) => (clock = i),
    });
    await careChecks(t, { a, b, c, v, portal, ids, post, day, linked, plan });
  } finally {
    access.today = original;
  }
}
