import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { windowFor } from '../backend/dist/billing/services/invoices.service.js';
export async function billingChecks(
  t,
  { a, b, c, v, portal, post, day, customer, setDay },
) {
  setDay(0);
  const today = day(0);
  const call = (id, fn, body, code = 201) =>
    post(
      'billing/' + id + '/' + fn,
      { operationKey: randomUUID(), ...body },
      code,
    );
  const ledger = (id) => b.request(v + 'billing/' + id + '/ledger');
  const issue = { period: 'DAILY', start: today, end: today, due: today };
  await t.test(
    'Scheduled unit rate, concurrent dispatch, reversal credit and receipt reconciliation',
    async () => {
      const id = await customer();
      const sub = await post('subscriptions', {
        customerId: id,
        pricing: 'PER_DELIVERY',
        billingFrequency: 'DAILY',
        startDate: today,
        endDate: day(6),
        agreedPrice: 120.25,
        items: [{ slotName: 'Lunch', quantity: 1, unitRate: 120.25 }],
      });
      const due = (await b.request(v + 'dispatch?customerId=' + id)).items[0];
      assert.equal(due.subscriptionId, sub.id);
      const mark = (item, status) =>
        post(
          'dispatch/mark',
          {
            items: [
              { occurrenceId: due.id, operationKey: randomUUID(), ...item },
            ],
          },
          status,
        );
      const entry = {
        status: 'DELIVERED',
        quantity: 2,
        proofUrl: 'https://example.org/proof',
      };
      const both = await Promise.all([
        mark(entry, [201, 409]),
        mark(entry, [201, 409]),
      ]);
      assert.equal(both.filter((x) => x.results).length, 1);
      assert.equal((await ledger(id)).billed, '240.50');
      await call(id, 'invoices', issue);
      await mark({ status: 'REVERSE', reason: 'Incorrect recipient' });
      assert.equal((await ledger(id)).outstanding, '0.00');
      await call(id, 'invoices', issue);
      const result = await ledger(id);
      assert.equal(result.invoices.length, 2);
      assert.ok(result.invoices.every((i) => i.due === '0.00'));
    },
  );
  await t.test(
    'Fixed weekly policy bills each contract cycle once',
    async () => {
      const id = await customer();
      await post('subscriptions', {
        customerId: id,
        pricing: 'FIXED_PERIOD',
        billingFrequency: 'WEEKLY',
        startDate: today,
        endDate: day(27),
        agreedPrice: 499.99,
        items: [{ slotName: 'Lunch', quantity: 1, unitRate: 80 }],
      });
      await call(id, 'invoices', issue);
      await call(id, 'invoices', issue, 409);
      setDay(7);
      await call(id, 'invoices', {
        period: 'CUSTOM',
        start: today,
        end: day(7),
        due: day(8),
      });
      assert.equal((await ledger(id)).billed, '999.98');
      assert.equal(
        (await ledger(id)).entries.filter((x) => x.kind === 'CHARGE').length,
        2,
      );
      setDay(0);
    },
  );
  const payment = {
    date: today,
    method: 'UPI',
    reference: randomUUID(),
    amount: '1500',
  };
  await t.test('Closed period windows including leap month', () => {
    assert.deepEqual(windowFor('2024-02-11', 'MONTHLY'), [
      '2024-02-01',
      '2024-02-29',
    ]);
    assert.deepEqual(windowFor('2024-02-11', 'WEEKLY'), [
      '2024-02-05',
      '2024-02-11',
    ]);
  });
  await t.test(
    'Opening 30, used 15, delivered one without rebilling and INR 500 advance',
    async () => {
      const { id } = await post('customers', {
        mode: 'EXISTING',
        externalKey: randomUUID(),
        name: 'Rahul Ledger',
        phone: '9423456781',
        status: 'ACTIVE',
        defaultQuantity: 1,
        unitRate: 100,
        opening: {
          joinedOn: day(-20),
          start: day(-20),
          expiry: day(15),
          totalUnits: 30,
          consumedUnits: 15,
          planAmount: 3000,
          previousPayments: [{ amount: 2000, reference: 'Old' }],
        },
      });
      const sub = async () =>
        (await b.request(v + 'customers/' + id + '/subscriptions')).items[0];
      const old = await sub();
      assert.equal(old.mealBalance.remainingMeals, 15);
      await b.request(
        v + 'subscriptions/' + old.id + '/schedule',
        {
          items: [
            {
              slotName: 'Lunch',
              quantity: 1,
              unitRate: 100,
              weekdays: [1, 2, 3, 4, 5, 6, 7],
            },
          ],
        },
        200,
        'PUT',
      );
      await post('dispatch/prepare', { date: today });
      const o = (await b.request(v + 'dispatch?customerId=' + id)).items[0];
      await post('dispatch/mark', {
        items: [
          {
            occurrenceId: o.id,
            status: 'DELIVERED',
            operationKey: randomUUID(),
          },
        ],
      });
      assert.equal((await sub()).mealBalance.remainingMeals, 14);
      assert.equal((await ledger(id)).outstanding, '1000.00');
      await call(id, 'invoices', issue, 409);
      await call(id, 'payments', payment);
      const s = await ledger(id);
      assert.equal(s.outstanding, '0.00');
      assert.equal(s.advance, '500.00');
      assert.equal(s.historical.length, 1);
      await call(id, 'payments', payment, 409);
    },
  );
  await t.test(
    'Partial and advance allocation, duplicate keys, refunds, automatic billing and isolation',
    async () => {
      const id = await customer();
      await a.request(v + 'billing/' + id + '/ledger', null, 403);
      await c.request(v + 'billing/' + id + '/ledger', null, 403);
      const own = await c.request(portal + 'billing?customerId=' + id);
      assert.notEqual(own.customerId, id);
      const adjust = (kind, amount) =>
        call(id, 'adjustments', { kind, amount, description: 'Adjustment' });
      await adjust('EXTRA', '1050.01');
      await adjust('DISCOUNT', '50.00');
      const invoice = await call(id, 'invoices', issue);
      await call(id, 'invoices', issue, 409);
      const command = {
        operationKey: randomUUID(),
        date: today,
        amount: '200.01',
        method: 'CASH',
        invoiceId: invoice.id,
      };
      const receipt = await call(id, 'payments', command);
      assert.equal((await call(id, 'payments', command)).id, receipt.id);
      assert.equal((await ledger(id)).invoices[0].due, '800.00');
      const p = await call(id, 'payments', {
        amount: '850',
        date: today,
        method: 'BANK_TRANSFER',
      });
      assert.equal((await ledger(id)).advance, '50.00');
      await call(id, 'refunds', {
        paymentId: p.id,
        amount: '150',
        reason: 'Correction',
      });
      const s = await ledger(id);
      assert.equal(s.outstanding, '100.00');
      assert.equal(s.invoices[0].due, s.outstanding);
      await call(
        id,
        'refunds',
        { paymentId: p.id, amount: '850', reason: 'Too much' },
        409,
      );
      await adjust('EXTRA', '25.50');
      await post('billing/automation', { frequency: 'DAILY' });
      setDay(1);
      await post('billing/run');
      assert.equal((await post('billing/run')).count, 0);
      const totals = await b.request(v + 'billing?customerId=' + id);
      assert.equal(totals.outstanding, '125.50');
      assert.equal(totals.overdue, 1);
      assert.equal((await ledger(id)).invoices.length, 2);
      await post('billing/automation', { frequency: 'OFF' });
      setDay(0);
    },
  );
}
