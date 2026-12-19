import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
export async function careChecks(
  t,
  { a, b, c, v, portal, ids, post, day, linked, plan },
) {
  const own = portal + 'care',
    other = 'customer/workspaces/' + ids[0] + '/care';
  const send = (path, data, status = 201) =>
    c.request(own + '/' + path, data, status);
  const decision = (id, status, code = 201) =>
    post(
      'support/' + id + '/decision',
      { status, message: 'Kitchen response' },
      code,
    );
  await t.test(
    'Customer profile, isolated complaints, attachments, responses and inbox',
    async () => {
      const me = await c.request('onboarding/customer');
      const data = {
        name: me.name,
        city: 'Surat',
        address: 'Home address',
        phone: me.phone,
        addresses: ['Work address'],
        mealPreference: 'CUSTOM',
        customPreference: 'Jain',
        billing: true,
        service: true,
      };
      const profile = await c.request('onboarding/customer/profile', data, 201);
      assert.equal(profile.customerPreferences.customPreference, 'Jain');
      await a.request(own, null, 403);
      await c.request(v + 'support', null, 403);
      const issue = {
        subject: 'Cold lunch',
        message: 'Please check',
        category: 'QUALITY',
        attachment: 'https://example.org/proof.jpg',
      };
      await send(
        'tickets',
        { ...issue, attachment: 'javascript:alert(1)' },
        400,
      );
      const ticket = await send('tickets', issue);
      assert.ok(
        (await c.request(own + '/tickets')).some((x) => x.id === ticket.id),
      );
      assert.ok(
        !(await c.request(other + '/tickets')).some((x) => x.id === ticket.id),
      );
      await a.request(
        v + 'support/' + ticket.id + '/decision',
        { status: 'RESOLVED', message: 'Test' },
        403,
      );
      await decision(ticket.id, 'IN_PROGRESS');
      await send('tickets/' + ticket.id + '/replies', { message: 'Thank you' });
      await decision(ticket.id, 'RESOLVED');
      await send(
        'tickets/' + ticket.id + '/replies',
        { message: 'After close' },
        404,
      );
      assert.equal(
        (await c.request(own + '/tickets')).find((x) => x.id === ticket.id)
          .messages.length,
        4,
      );
      const state = await c.request(own);
      assert.ok(state.alerts.some((x) => x.title === 'Vendor response'));
      await send('read', {});
    },
  );
  await t.test(
    'Reviewed plan lifecycle and delivery address applied only to the selected vendor',
    async () => {
      const request = (category, target, code = 201) =>
        send('requests', { category, target }, code);
      const address = await send('requests', {
        category: 'ADDRESS',
        address: 'Work address',
      });
      await decision(address.id, 'APPROVED');
      assert.equal(
        (await b.request(v + 'customers/' + linked)).address ??
          (await b.request(v + 'customers/' + linked)).customer?.address,
        'Work address',
      );
      const p = await plan(
        {},
        { items: [{ slotName: 'Breakfast', quantity: 2, unitRate: 55 }] },
      );
      await request('ACTIVATE', randomUUID(), 404);
      const item = await request('ACTIVATE', p.id);
      await request('ACTIVATE', p.id, 409);
      await decision(item.id, 'APPROVED');
      await decision(item.id, 'APPROVED', 404);
      const contract = (
        await c.request(portal + 'overview')
      ).subscriptions.find((x) => x.plan?.id === p.id);
      assert.ok(contract);
      const pref = await request('PREFERENCE', contract.id);
      await decision(pref.id, 'APPROVED');
      const calendar = await c.request(
        own + '/deliveries?month=' + day(0).slice(0, 7),
      );
      assert.ok(calendar.items.some((x) => x.slot === 'Breakfast'));
      await c.request(
        portal + 'subscriptions/' + contract.id + '/extra-meals',
        { serviceDate: day(1), requestedQuantity: 1 },
        201,
      );
      const renewal = await request('RENEW', contract.id);
      await decision(renewal.id, 'APPROVED');
      const cancel = await request('CANCEL', contract.id);
      await decision(cancel.id, 'APPROVED');
      assert.equal(
        (await c.request(portal + 'overview')).subscriptions.find(
          (x) => x.id === contract.id,
        ).status,
        'CANCELLED',
      );
    },
  );
  await t.test(
    'Disconnect revokes only this link and preserves customer financial history',
    async () => {
      const before = await b.request(v + 'billing/' + linked + '/ledger');
      await send('disconnect', { confirm: false }, 400);
      await send('disconnect', { confirm: true });
      await c.request(own, null, 403);
      await c.request(portal + 'billing', null, 403);
      await c.request(other);
      assert.equal(
        (await b.request(v + 'billing/' + linked + '/ledger')).balance,
        before.balance,
      );
      assert.ok(
        (await c.request('auth/me')).inactiveConnections.some(
          (x) => x.status === 'UNLINKED',
        ),
      );
    },
  );
}
