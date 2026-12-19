import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export async function exerciseCrm(
  t,
  { a, b, c, db, user, ids, codes, customer, browser },
) {
  const routes = ids.map((id) => 'vendors/' + id + '/customers');
  const [path, other] = routes;
  const dashboard = 'vendors/' + ids[0] + '/dashboard';
  const contact = {
    ...customer,
    area: 'Adajan',
    status: 'ACTIVE',
    defaultQuantity: 1,
    unitRate: 100,
    email: 'anita@example.org',
  };
  delete contact.city;
  const opening = {
    joinedOn: '2025-06-01',
    start: '2025-06-02',
    expiry: '2090-07-01',
    totalUnits: 30,
    consumedUnits: 15,
    planAmount: 3000,
    previousPayments: [
      { amount: 2000, paidOn: '2025-06-03', reference: 'cash-01' },
    ],
  };
  const data = {
    ...contact,
    mode: 'EXISTING',
    opening,
    externalKey: 'import-42',
  };
  const before = await a.request(dashboard);
  await t.test(
    'Live payment and refund history stays scoped to the correct customer',
    async () => {
      const [regular] = (await a.request(path + '?q=Regular')).items;
      const history = path + '/' + regular.id + '/history?type=payments';
      const payments = await a.request(history);
      assert.equal(payments.total, 2);
      assert.equal(payments.items[1].source, 'HISTORICAL');
      assert.equal(+payments.items[1].amount, 2500);
      assert.equal(
        (await a.request(history + '&limit=1&page=2')).items[0].source,
        'HISTORICAL',
      );
      assert.equal(payments.items[0].source, 'LIVE');
      assert.equal(+payments.items[0].amount, 1000);
      assert.equal(+payments.items[0].refunds[0].amount, 200);
      assert.equal((await a.request(path + '?q=%25')).total, 0);
      await a.request(
        path + '/' + regular.id + '/history?type=invoices',
        null,
        400,
      );
    },
  );
  let id;
  await t.test(
    'CRM rejects anonymous, customer and foreign access, impossible dates, extra fields and invalid opening values',
    async () => {
      await browser().request(path, null, 401);
      await c.request(path, null, 403);
      await c.request(path, data, 403);
      await a.request(other, null, 403);
      await a.request(other, data, 403);
      for (const invalid of [
        { mode: 'NEW' },
        { defaultQuantity: 0.75 },
        { tenantId: ids[1] },
        { opening: null },
        { opening: { ...opening, expiry: '2024-05-01' } },
        { opening: { ...opening, consumedUnits: 31 } },
        {
          opening: {
            ...opening,
            previousPayments: [
              ...opening.previousPayments,
              ...opening.previousPayments,
            ],
          },
        },
        { opening: { ...opening, pendingDues: 1000 } },
        { opening: { ...opening, totalUnits: 10.25 } },
        { opening: { ...opening, planAmount: -10 } },
      ])
        await a.request(path, { ...data, ...invalid }, 400);
      assert.equal((await a.request(path + '?q=anita')).total, 0);
      await a.request(path + '?page=0', null, 400);
      await a.request(path + '?limit=1000', null, 400);
    },
  );
  await t.test(
    '30 meals, 15 consumed and ₹2,000 received produce one ₹1,000 opening, no duplicate billing',
    async () => {
      const result = await a.request(path, data, 201);
      id = result.id;
      assert.deepEqual(result.opening, {
        remainingUnits: '15',
        openingBalance: '1000.00',
        pendingDues: '1000.00',
        advanceCredit: '0.00',
      });
      const d = await a.request(dashboard);
      assert.equal(d.customers.active, before.customers.active + 1);
      assert.equal(+d.finance.outstanding, +before.finance.outstanding + 1000);
      assert.equal(d.finance.received, before.finance.received);
      assert.equal(d.finance.revenue, before.finance.revenue);
      const profile = await a.request(path + '/' + id);
      assert.equal(+profile.openingPlan.remainingUnits, 15);
      assert.equal(profile.serviceStart.slice(0, 10), opening.joinedOn);
      assert.equal(
        profile.openingPlan.originalEnd.slice(0, 10),
        opening.expiry,
      );
      const history = path + '/' + id + '/history?type=';
      const receipt = await a.request(history + 'payments');
      assert.equal(receipt.total, 1);
      assert.equal(receipt.items[0].source, 'HISTORICAL');
      assert.equal(+receipt.items[0].amount, 2000);
      assert.equal((await a.request(history + 'subscriptions')).total, 1);
      assert.equal((await a.request(history + 'deliveries')).total, 0);
      await db.scoped(
        user,
        async (tx) => {
          const where = { tenantId: ids[0], customerId: id };
          assert.equal(await tx.charge.count({ where }), 0);
          assert.equal(await tx.payment.count({ where }), 0);
          assert.equal(
            (await tx.subscription.findFirst({ where })).billedThroughAtOpening
              .toISOString()
              .slice(0, 10),
            opening.expiry,
          );
        },
        ids[0],
      );
    },
  );
  await t.test(
    'Duplicate imports, normalized phone, email and key are blocked even across archives',
    async () => {
      await a.request(path, data, 409);
      await a.request(
        path,
        {
          ...data,
          externalKey: 'diff',
          phone: '+91 ' + contact.phone,
          email: 'another@example.org',
        },
        409,
      );
      await a.request(
        path,
        {
          ...data,
          externalKey: 'diff',
          phone: '8888888890',
          email: 'ANITA@example.org',
        },
        409,
      );
      await a.request(
        path,
        { ...data, phone: '8888888890', email: 'other@example.org' },
        409,
      );
      await b.request(other + '/' + id, null, 404);
      await b.request(other + '/' + id + '/history?type=payments', null, 404);
      await b.request(other + '/' + id, contact, 404, 'PUT');
      await b.request(other + '/' + id + '/archive', {}, 404, 'PATCH');
      assert.equal(
        await db.scoped(
          user,
          (tx) => tx.customer.count({ where: { id } }),
          ids[1],
        ),
        0,
      );
      await assert.rejects(
        db.scoped(
          user,
          (tx) =>
            tx.customer.create({
              data: {
                tenantId: ids[1],
                name: 'Forbidden',
                liveFrom: new Date(),
              },
            }),
          ids[1],
        ),
        /row-level security|permission denied/i,
      );
    },
  );
  await t.test(
    'Edit defaults and status, search, pagination, archive and restore retain signed history',
    async () => {
      const url = path + '/' + id;
      await b.request(
        url,
        {
          ...contact,
          status: 'VACATION',
          unitRate: 123.45,
          defaultQuantity: 2,
        },
        200,
        'PUT',
      );
      const found = await a.request(
        path +
          '?status=VACATION&area=adajan&q=ANITA&sort=NAME_DESC&page=1&limit=1',
      );
      assert.equal(found.total, 1);
      assert.equal(found.items[0].id, id);
      assert.equal(+found.items[0].unitRate, 123.45);
      assert.equal(
        (await a.request(path + '?q=9876543211&page=2&limit=1')).items.length,
        0,
      );
      await a.request(url, { ...contact, status: 'INACTIVE' }, 200, 'PUT');
      assert.equal(
        (await a.request(dashboard)).customers.inactive,
        before.customers.inactive + 1,
      );
      await a.request(url + '/archive', {}, 200, 'PATCH');
      await a.request(url, contact, 404, 'PUT');
      await a.request(path, data, 409);
      assert.equal(
        (await a.request(path + '?status=ARCHIVED&q=Anita')).total,
        1,
      );
      assert.equal((await a.request(path + '?q=Anita')).total, 0);
      assert.equal(
        (await a.request(dashboard)).customers.total,
        before.customers.total,
      );
      assert.equal(
        +(await a.request(dashboard)).finance.outstanding,
        +before.finance.outstanding + 1000,
      );
      await a.request(url + '/restore', {}, 200, 'PATCH');
      assert.equal(+(await a.request(url)).openingPlan.agreedPrice, 3000);
    },
  );
  await t.test(
    'New offline record, prior debt, extra advance, expired plan and concurrent create',
    async () => {
      const input = {
        ...contact,
        mode: 'NEW',
        phone: '9000000033',
        email: 'offline@example.org',
        name: 'Ravi',
      };
      const offline = await a.request(path, input, 201);
      assert.equal(offline.opening, null);
      assert.equal(
        (await a.request(path + '/' + offline.id)).customerLink,
        null,
      );
      await a.request(path + '/' + offline.id, { ...contact }, 409, 'PUT');
      const credit = await a.request(
        path,
        {
          ...data,
          externalKey: 'credit',
          phone: '9000000044',
          email: 'credit@example.org',
          opening: {
            ...opening,
            expiry: '2025-07-01',
            priorBalance: 50,
            advance: 1250,
          },
        },
        201,
      );
      assert.equal(credit.opening.advanceCredit, '200.00');
      const creditPath = path + '/' + credit.id;
      assert.equal((await a.request(creditPath)).finance.credit, '200.00');
      assert.equal(
        (await a.request(creditPath + '/history?type=payments&limit=1&page=2'))
          .items[0].source,
        'ADVANCE',
      );
      assert.equal(
        (await a.request(creditPath + '/history?type=subscriptions')).items[0]
          .status,
        'EXPIRED',
      );
      const concurrent = {
        ...input,
        phone: '9000000055',
        email: randomUUID() + '@example.org',
      };
      const results = await Promise.all(
        [a, b].map((client) => client.request(path, concurrent, [201, 409])),
      );
      assert.equal(results.filter((r) => r.id).length, 1);
      assert.equal((await a.request(path + '?q=9000000055')).total, 1);
    },
  );
  await t.test(
    'Link only after confirmation, reject and retry, separate vendor records, archive revokes access',
    async () => {
      const one = (await a.request(path + '/requests')).items[0];
      const conflicting = {
        ...contact,
        mode: 'NEW',
        name: 'Other profile',
        phone: '9552220011',
        email: one.user.email,
      };
      const otherProfile = await a.request(path, conflicting, 201);
      assert.equal(
        (await a.request(path + '/requests')).items[0].matches.length,
        2,
      );
      await a.request(
        path + '/requests/' + one.id + '/approve',
        { customerId: id },
        409,
        'PATCH',
      );
      const { mode, ...edited } = conflicting;
      await a.request(
        path + '/' + otherProfile.id,
        { ...edited, email: 'other-profile@example.org' },
        200,
        'PUT',
      );
      assert.equal(one.matches[0].id, id);
      const review = path + '/requests/' + one.id + '/approve';
      await c.request(review, { customerId: id }, 403, 'PATCH');
      await a.request(review, { customerId: randomUUID() }, 409, 'PATCH');
      await a.request(review, { create: true }, 409, 'PATCH');
      await a.request(review, { customerId: id }, 200, 'PATCH');
      await a.request(review, { customerId: id }, 404, 'PATCH');
      assert.equal((await a.request(path + '?q=9876543211')).total, 1);
      const two = (await b.request(other + '/requests')).items[0];
      await b.request(
        other + '/requests/' + two.id + '/reject',
        {},
        200,
        'PATCH',
      );
      assert.equal((await c.request('auth/me')).workspaces.length, 1);
      assert.ok((await c.request('auth/me')).inactiveConnections.some(x=>x.status==='REJECTED'));
      await c.request('onboarding/connections', { joinCode: codes[1] }, 201);
      const approved = await b.request(
        other + '/requests/' + two.id + '/approve',
        { create: true },
        200,
        'PATCH',
      );
      assert.notEqual(approved.customerId, id);
      assert.equal(
        (await c.request('auth/me')).workspaces.filter(
          (w) => w.status === 'ACTIVE',
        ).length,
        2,
      );
      await a.request(path + '/' + id + '/archive', {}, 200, 'PATCH');
      await a.request(path + '/' + id + '/restore', {}, 200, 'PATCH');
      assert.equal((await c.request('auth/me')).workspaces.length, 1);
      await c.request('onboarding/connections', { joinCode: codes[0] }, 201);
      await a.request(review, { customerId: id }, 200, 'PATCH');
      assert.equal(
        (await a.request(path + '/' + id)).customerLink.status,
        'ACTIVE',
      );
      assert.equal((await a.request(dashboard)).requests.joins, 0);
    },
  );
}
