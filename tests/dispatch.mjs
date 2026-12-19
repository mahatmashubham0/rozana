import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { shownStatus } from '../backend/dist/dispatch/dispatch.service.js';
export async function dispatchChecks(
  t,
  { a, b, c, v, post, read, assign, plan, day, customer, setDay },
) {
  const mark = (items, code = 201) => post('dispatch/mark', { items }, code);
  await t.test('Local scheduled and pending status', () => {
    assert.equal(shownStatus('SCHEDULED', day(1), day(0)), 'SCHEDULED');
    assert.equal(shownStatus('SCHEDULED', day(0), day(0)), 'PENDING');
  });
  await t.test(
    'Delivery queue retries, previous date, reversal, route ownership and bulk rollback',
    async () => {
      setDay(0);
      const customerId = await customer(),
        id = await assign(await plan(), customerId);
      const route = await post('dispatch/routes', {
        name: 'Early route',
        customerIds: [customerId],
      });
      const path = v + 'dispatch?routeId=' + route.id + '&limit=10';
      await a.request(path, null, 403);
      await c.request(path, null, 403);
      const rows = (await b.request(path)).items;
      assert.equal(rows.length, 2);
      const cmd = (o, status = 'DELIVERED') => ({
        status,
        operationKey: randomUUID(),
        occurrenceId: o.id,
      });
      const first = cmd(rows[0]);
      await mark([first, cmd((await read(id)).upcoming[2])], 409);
      assert.equal((await read(id)).units.consumed, 0);
      await mark([first]);
      assert.ok((await mark([first])).results[0].replayed);
      await mark([{ ...first, quantity: 4 }], 409);
      assert.equal((await read(id)).units.consumed, 1);
      await mark([{ ...cmd(rows[0], 'REVERSE'), reason: 'Wrong stop' }]);
      assert.equal((await read(id)).units.consumed, 0);
      const correction = (await b.request(path)).items.find(
        (r) => r.status === 'CANCELLED',
      );
      await mark([
        { ...cmd(correction, 'REOPEN'), reason: 'Customer available' },
      ]);
      await mark([cmd(correction)]);
      assert.equal((await read(id)).units.consumed, 1);
      setDay(1);
      await mark([cmd(rows[1])], 400);
      await mark([{ ...cmd(rows[1]), confirmPast: true }]);
      assert.equal((await read(id)).units.consumed, 2);
      setDay(0);
      await post('dispatch/routes', {
        name: 'Early route',
        id: route.id,
        customerIds: [],
        archive: true,
      });
    },
  );
}
