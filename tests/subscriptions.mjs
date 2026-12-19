import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

function addDays(dateStr, days) {
  return new Date(Date.parse(dateStr + 'T00:00:00Z') + days * 86400000)
    .toISOString()
    .slice(0, 10);
}

export async function exerciseSubscriptions(
  t,
  { a, b, c, db, user, ids, customer, browser },
) {
  const v0 = 'vendors/' + ids[0] + '/';
  const v1 = 'vendors/' + ids[1] + '/';
  const c0 = 'customer/workspaces/' + ids[0] + '/';

  const dashBefore = await a.request(v0 + 'dashboard');
  const today = dashBefore.today;

  await t.test(
    'Swagger exposes Phase 6 endpoints and RBAC/RLS/ServiceType guards block unauthorized & disabled types',
    async () => {
      const spec = await browser().request('docs-json');
      for (const p of [
        '/api/vendors/{tenantId}/catalog',
        '/api/vendors/{tenantId}/plans',
        '/api/vendors/{tenantId}/plans/{id}',
        '/api/vendors/{tenantId}/subscriptions',
        '/api/vendors/{tenantId}/subscriptions/{id}',
        '/api/vendors/{tenantId}/subscriptions/{id}/skip',
        '/api/vendors/{tenantId}/subscriptions/{id}/pause',
        '/api/vendors/{tenantId}/subscriptions/{id}/resume',
        '/api/vendors/{tenantId}/subscriptions/{id}/renew',
        '/api/vendors/{tenantId}/subscriptions/{id}/cancel',
        '/api/vendors/{tenantId}/leave-requests',
        '/api/vendors/{tenantId}/extra-meals',
        '/api/vendors/{tenantId}/holidays',
        '/api/vendors/{tenantId}/menus/daily',
        '/api/vendors/{tenantId}/menus/weekly',
        '/api/customer/workspaces/{tenantId}/overview',
      ]) {
        assert.ok(spec.paths[p], 'Missing Swagger path ' + p);
      }

      // Anonymous & customer rejected on vendor subscription routes
      await browser().request(v0 + 'plans', null, 401);
      await c.request(v0 + 'plans', null, 403);
      await c.request(v0 + 'subscriptions', null, 403);
      await a.request(v1 + 'plans', null, 403);

      // Milk & RO Water disabled currently
      await a.request(
        v0 + 'catalog/services',
        {
          name: 'Buffalo Milk',
          businessTypeCode: 'MILK',
          unit: 'litre',
          quantityStep: 0.5,
          baseRate: 70,
        },
        400,
      );
      await a.request(
        v0 + 'plans',
        {
          name: 'RO Can Pack',
          cadence: 'MONTHLY',
          pricing: 'PREPAID_UNITS',
          billingFrequency: 'MONTHLY',
          price: 900,
          includedUnits: 30,
          businessTypeCode: 'RO_WATER',
          items: [{ slotName: 'Lunch', quantity: 1, unitRate: 30 }],
        },
        400,
      );

      // Whole meals required for Tiffin
      await a.request(
        v0 + 'plans',
        {
          name: 'Fractional Tiffin',
          cadence: 'MONTHLY',
          pricing: 'FIXED_PERIOD',
          billingFrequency: 'MONTHLY',
          price: 2000,
          items: [{ slotName: 'Lunch', quantity: 1.5, unitRate: 100 }],
        },
        400,
      );
    },
  );

  let lunchPlanId, combinedPlanId, perDeliveryPlanId;

  await t.test(
    'Plans CRUD: Daily/Weekly/Monthly/Custom, individual & combined slots, archive/restore, price history isolation',
    async () => {
      const cat = await a.request(v0 + 'catalog');
      assert.equal(cat.businessTypes.find((b) => b.code === 'TIFFIN').enabled, true);
      assert.equal(cat.businessTypes.find((b) => b.code === 'MILK').enabled, false);
      assert.equal(cat.businessTypes.find((b) => b.code === 'RO_WATER').enabled, false);

      // Manager (`b`) can also create & manage plans on tenant 0
      const createdLunch = await b.request(
        v0 + 'plans',
        {
          name: 'Rahul 30 Lunch Pack',
          description: '30 lunches for ₹3,000',
          cadence: 'MONTHLY',
          pricing: 'PREPAID_UNITS',
          billingFrequency: 'ONE_TIME',
          price: 3000,
          includedUnits: 30,
          validityDays: 30,
          deliveryDays: [1, 2, 3, 4, 5, 6, 7],
          mealPreference: 'VEG',
          items: [{ slotName: 'Lunch', quantity: 1, unitRate: 100 }],
        },
        201,
      );
      lunchPlanId = createdLunch.id;
      assert.equal(Number(createdLunch.price), 3000);
      assert.equal(Number(createdLunch.includedUnits), 30);

      // Combined meal plan (Breakfast + Dinner) with custom Jain preference & Mon-Sat schedule billed weekly
      const combined = await a.request(
        v0 + 'plans',
        {
          name: 'Custom Jain Combo',
          cadence: 'CUSTOM',
          pricing: 'FIXED_PERIOD',
          billingFrequency: 'WEEKLY',
          price: 2400,
          validityDays: 15,
          deliveryDays: [1, 2, 3, 4, 5, 6],
          mealPreference: 'CUSTOM',
          customPreference: 'Jain (No Onion/Garlic)',
          items: [
            { slotName: 'Breakfast', quantity: 1, unitRate: 60 },
            { slotName: 'Dinner', quantity: 1, unitRate: 110 },
          ],
        },
        201,
      );
      combinedPlanId = combined.id;
      assert.equal(combined.planItems.length, 2);
      assert.equal(combined.customPreference, 'Jain (No Onion/Garlic)');

      // Pay-per-delivery daily/monthly billed plan
      const perDel = await a.request(
        v0 + 'plans',
        {
          name: 'Pay Per Lunch',
          cadence: 'DAILY',
          pricing: 'PER_DELIVERY',
          billingFrequency: 'MONTHLY',
          price: 110,
          deliveryDays: [1, 2, 3, 4, 5],
          mealPreference: 'NON_VEG',
          items: [{ slotName: 'Lunch', quantity: 1, unitRate: 110 }],
        },
        201,
      );
      perDeliveryPlanId = perDel.id;

      const list = await a.request(v0 + 'plans?status=ACTIVE');
      assert.equal(list.total, 3);

      // Archive & restore
      await a.request(v0 + 'plans/' + perDeliveryPlanId + '/archive', {}, 200, 'PATCH');
      assert.equal((await a.request(v0 + 'plans?status=ARCHIVED')).total, 1);
      await a.request(v0 + 'plans/' + perDeliveryPlanId + '/restore', {}, 200, 'PATCH');
      assert.equal((await a.request(v0 + 'plans?status=ACTIVE')).total, 3);
    },
  );

  let rahulId, rahulSubId, rahulDinnerSubId;

  await t.test(
    'Rahul example: 30 lunches for ₹3,000, 10 deliveries -> 20 remain, skip 2 eligible days preserves credits & extends expiry',
    async () => {
      // Configure vendor policy: LOCAL_CLOCK 23:59 same day, PER_SKIPPED_SLOT extension capped at 10 days, AUTOMATIC leave extension PER_LEAVE_DAY? Let's test PER_SKIPPED_SLOT first!
      await a.request(
        v0 + 'settings',
        {
          timezone: 'Asia/Kolkata',
          expiryNoticeDays: 10,
          skipMode: 'LOCAL_CLOCK',
          clockMinute: 1439,
          daysBefore: 0,
          lunchCutoff: 1439,
          leavePolicy: 'APPROVAL_REQUIRED',
          leaveNoticeHours: 0,
          maxLeaveDays: 10,
          extensionRule: 'PER_SKIPPED_SLOT',
          extensionLimitDays: 10,
        },
        200,
        'PUT',
      );

      // Create Rahul customer and link him? Actually let's test BOTH vendor-assigned Rahul AND customer-linked Anita (from `c`)!
      const rahulRes = await a.request(
        v0 + 'customers',
        {
          mode: 'NEW',
          name: 'Rahul Sharma',
          phone: '9123456780',
          email: 'rahul.sharma@example.org',
          area: 'Vesu',
          status: 'ACTIVE',
          defaultQuantity: 1,
          unitRate: 100,
        },
        201,
      );
      rahulId = rahulRes.id;

      // Assign 30 lunches for ₹3,000
      const rahulSub = await a.request(
        v0 + 'subscriptions',
        {
          customerId: rahulId,
          planId: lunchPlanId,
          startDate: today,
        },
        201,
      );
      rahulSubId = rahulSub.id;
      assert.equal(rahulSub.status, 'ACTIVE');
      assert.equal(rahulSub.mealBalance.totalMeals, 30);
      assert.equal(rahulSub.mealBalance.remainingMeals, 30);
      assert.equal(rahulSub.effectiveEnd, addDays(today, 29));

      // Edit the plan price to ₹3,500 AFTER assigning -> Rahul's subscription MUST keep ₹3,000!
      await a.request(
        v0 + 'plans/' + lunchPlanId,
        {
          name: 'Rahul 30 Lunch Pack',
          cadence: 'MONTHLY',
          pricing: 'PREPAID_UNITS',
          billingFrequency: 'ONE_TIME',
          price: 3500,
          includedUnits: 30,
          validityDays: 30,
          deliveryDays: [1, 2, 3, 4, 5, 6, 7],
          mealPreference: 'VEG',
          items: [{ slotName: 'Lunch', quantity: 1, unitRate: 120 }],
        },
        200,
        'PUT',
      );
      const rahulAfterPlanEdit = await a.request(v0 + 'subscriptions/' + rahulSubId);
      assert.equal(Number(rahulAfterPlanEdit.agreedPrice), 3000);

      // Duplicate overlapping Lunch subscription for Rahul MUST be blocked (409)!
      await a.request(
        v0 + 'subscriptions',
        {
          customerId: rahulId,
          planId: perDeliveryPlanId,
          startDate: addDays(today, 2),
        },
        409,
      );

      // Assigning a DIFFERENT meal slot (Dinner + Breakfast) to Rahul MUST succeed (multiple subscriptions per customer)!
      const dinnerSub = await a.request(
        v0 + 'subscriptions',
        {
          customerId: rahulId,
          planId: combinedPlanId,
          startDate: today,
        },
        201,
      );
      rahulDinnerSubId = dinnerSub.id;
      assert.equal((await a.request(v0 + 'customers/' + rahulId + '/subscriptions')).total, 2);

      // Simulate 10 confirmed deliveries for Rahul's Lunch subscription (using DB rows for 10 historical/live deliveries within valid dates)
      // Since occurrences start at today (>= liveFrom), insert 10 confirmed deliveries on occurrences [today+10 .. today+19] or pick 10 occurrences!
      // Wait: `check_cutover` requires serviceDate >= liveFrom (today). Let's mark occurrences at today+20..today+29 as DELIVERED with 10 Delivery rows (`unitsDebited = 1`)!
      const detailBefore = await a.request(v0 + 'subscriptions/' + rahulSubId);
      const tenOccs = detailBefore.occurrences.slice(10, 20);
      assert.equal(tenOccs.length, 10);

      const adminDb = new PrismaClient({
        datasources: { db: { url: process.env.DATABASE_URL } },
      });
      try {
        await adminDb.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT set_config('app.user_id',${user},true),set_config('app.tenant_id',${ids[0]},true)`;
          for (let i = 0; i < tenOccs.length; i++) {
            const occ = tenOccs[i];
            await tx.occurrence.update({
              where: { id: occ.id },
              data: { status: 'DELIVERED' },
            });
            await tx.delivery.create({
              data: {
                tenantId: ids[0],
                subscriptionId: rahulSubId,
                occurrenceId: occ.id,
                operationKey: 'test-deliv-' + i,
                actualQuantity: 1,
                unitRate: 100,
                unitsDebited: 1,
                deliveredAt: new Date(),
                serviceDate: new Date(occ.serviceDate),
              },
            });
          }
        });
      } finally {
        await adminDb.$disconnect();
      }

      const afterTenDeliveries = await a.request(v0 + 'subscriptions/' + rahulSubId);
      assert.equal(afterTenDeliveries.mealBalance.totalMeals, 30);
      assert.equal(afterTenDeliveries.mealBalance.consumedMeals, 10);
      assert.equal(afterTenDeliveries.mealBalance.remainingMeals, 20);

      // Rahul skips 2 eligible days (today+1 and today+2)
      const skipKey = 'skip-rahul-2days';
      const skipRes = await a.request(
        v0 + 'subscriptions/' + rahulSubId + '/skip',
        {
          fromDate: addDays(today, 1),
          toDate: addDays(today, 2),
          operationKey: skipKey,
          reason: 'Out of town',
        },
        201,
      );
      assert.equal(skipRes.skippedCount, 2);
      assert.equal(skipRes.extendedDays, 2);
      assert.equal(skipRes.effectiveEnd, addDays(today, 31));

      // Idempotent replay with same operationKey does NOT double-extend
      const replaySkip = await a.request(
        v0 + 'subscriptions/' + rahulSubId + '/skip',
        {
          fromDate: addDays(today, 1),
          toDate: addDays(today, 2),
          operationKey: skipKey,
        },
        201,
      );
      assert.equal(replaySkip.idempotent, true);

      // Re-skipping with a new key on already-skipped days fails
      await a.request(
        v0 + 'subscriptions/' + rahulSubId + '/skip',
        {
          date: addDays(today, 1),
        },
        400,
      );

      // Verify Rahul still has 20 remaining meals and effectiveEnd extended by 2 days!
      const afterSkip = await a.request(v0 + 'subscriptions/' + rahulSubId);
      assert.equal(afterSkip.mealBalance.consumedMeals, 10);
      assert.equal(afterSkip.mealBalance.remainingMeals, 20);
      assert.equal(afterSkip.mealBalance.skippedCount, 2);
      assert.equal(afterSkip.effectiveEnd, addDays(today, 31));
    },
  );

  await t.test(
    'Customer self-service portal: cutoff enforcement, skip, vacation/leave, extra meals, vendor approvals, and RLS',
    async () => {
      // Find Anita (linked to client `c`) on tenant ids[0]
      const anitaList = await a.request(v0 + 'customers?q=9876543211');
      const anitaId = anitaList.items[0].id;

      // Assign Anita a fresh Lunch subscription starting today (her imported opening plan expires 2090? Wait: crm.mjs imported Anita with expiry 2090-07-01 WITHOUT SubscriptionItems, so no item overlap!)
      const anitaSub = await a.request(
        v0 + 'subscriptions',
        {
          customerId: anitaId,
          planId: lunchPlanId,
          startDate: today,
          agreedPrice: 3000,
        },
        201,
      );

      // Verify customer `c` sees her subscription in customer portal overview
      const portalBefore = await c.request(c0 + 'overview');
      assert.ok(portalBefore.subscriptions.some((s) => s.id === anitaSub.id));

      // Verify customer `c` CANNOT skip Rahul's subscription (RLS + ownership check -> 404)
      await c.request(
        c0 + 'subscriptions/' + rahulSubId + '/skip',
        { date: addDays(today, 1) },
        404,
      );

      // Configure tight cutoff: LOCAL_CLOCK 00:01 (minute 1) 0 daysBefore on today -> past cutoff for today, allowed for tomorrow!
      await a.request(
        v0 + 'settings',
        {
          timezone: 'Asia/Kolkata',
          expiryNoticeDays: 10,
          skipMode: 'LOCAL_CLOCK',
          clockMinute: 1,
          daysBefore: 0,
          leavePolicy: 'APPROVAL_REQUIRED',
          leaveNoticeHours: 0,
          maxLeaveDays: 5,
          extensionRule: 'PER_SKIPPED_SLOT',
          extensionLimitDays: 10,
        },
        200,
        'PUT',
      );

      // Customer trying to skip TODAY (past 00:01 cutoff) MUST be rejected with 400!
      await c.request(
        c0 + 'subscriptions/' + anitaSub.id + '/skip',
        { date: today },
        400,
      );

      // Customer skipping TOMORROW succeeds and preserves credits + extends expiry by 1 day!
      const custSkip = await c.request(
        c0 + 'subscriptions/' + anitaSub.id + '/skip',
        { date: addDays(today, 1), reason: 'Travel' },
        201,
      );
      assert.equal(custSkip.skippedCount, 1);
      assert.equal(custSkip.extendedDays, 1);

      // Customer requests extra meal for today+3
      const extraDate = addDays(today, 3);
      const extraReq = await c.request(
        c0 + 'subscriptions/' + anitaSub.id + '/extra-meals',
        { serviceDate: extraDate, extraQuantity: 2, note: 'Guest visiting' },
        201,
      );
      assert.equal(extraReq.status, 'PENDING');

      // Duplicate pending extra meal request on same date is blocked (409)
      await c.request(
        c0 + 'subscriptions/' + anitaSub.id + '/extra-meals',
        { serviceDate: extraDate, extraQuantity: 1 },
        409,
      );

      // Vendor sees notification and approves extra meal request
      const dashWithReq = await a.request(v0 + 'dashboard');
      assert.ok(dashWithReq.requests.quantity >= 1);
      await a.request(
        v0 + 'extra-meals/' + extraReq.id + '/approve',
        {},
        200,
        'PATCH',
      );

      // Verify plannedQuantity increased to 3, NO Charge created, NO meal credit deducted!
      const anitaDetail = await a.request(v0 + 'subscriptions/' + anitaSub.id);
      const occOnExtra = anitaDetail.occurrences.find(
        (o) => o.serviceDate === extraDate,
      );
      assert.equal(Number(occOnExtra.plannedQuantity), 3);
      assert.equal(anitaDetail.mealBalance.consumedMeals, 0);
      assert.equal(anitaDetail.mealBalance.remainingMeals, 30);

      // Switch extensionRule to PER_LEAVE_DAY, submit & approve LeaveRequest covering today+1 (already skipped!) and today+4..today+5 (2 scheduled days)
      // Overlapping skipped day (today+1) must NOT double-extend! Only the 2 scheduled days (today+4, today+5) count!
      await a.request(
        v0 + 'settings',
        {
          timezone: 'Asia/Kolkata',
          expiryNoticeDays: 10,
          skipMode: 'LOCAL_CLOCK',
          clockMinute: 1,
          daysBefore: 0,
          leavePolicy: 'APPROVAL_REQUIRED',
          leaveNoticeHours: 0,
          maxLeaveDays: 7,
          extensionRule: 'PER_LEAVE_DAY',
          extensionLimitDays: 10,
        },
        200,
        'PUT',
      );
      const leaveReq = await c.request(
        c0 + 'subscriptions/' + anitaSub.id + '/leave-requests',
        {
          startsOn: addDays(today, 1),
          endsOn: addDays(today, 5),
          reason: 'Family function',
        },
        201,
      );
      // Wait: today+3 has an approved extra meal on SCHEDULED, today+1 is SKIPPED, today+2,3,4,5 are SCHEDULED = 4 newly on-leave days!
      const approvedLeave = await a.request(
        v0 + 'leave-requests/' + leaveReq.id + '/approve',
        {},
        200,
        'PATCH',
      );
      assert.equal(approvedLeave.extensionDays, 4);
    },
  );

  await t.test(
    'Lifecycle (Scheduled -> Activate -> Pause -> Resume -> Renew -> Cancel), Holidays, Migrated Subscription, Menus & Dashboard',
    async () => {
      // 1. Scheduled -> Activate -> Pause -> Resume -> Renew -> Cancel
      const cust2 = await a.request(
        v0 + 'customers',
        {
          mode: 'NEW',
          name: 'Kiran Joshi',
          phone: '9123456781',
          email: 'kiran@example.org',
          status: 'ACTIVE',
          defaultQuantity: 1,
        },
        201,
      );
      const schedSub = await a.request(
        v0 + 'subscriptions',
        {
          customerId: cust2.id,
          planId: lunchPlanId,
          startDate: today,
          activateImmediately: false,
        },
        201,
      );
      assert.equal(schedSub.status, 'SCHEDULED');

      await a.request(v0 + 'subscriptions/' + schedSub.id + '/activate', {}, 200);
      assert.equal((await a.request(v0 + 'subscriptions/' + schedSub.id)).status, 'ACTIVE');

      await a.request(v0 + 'subscriptions/' + schedSub.id + '/pause', {}, 200);
      assert.equal((await a.request(v0 + 'subscriptions/' + schedSub.id)).status, 'PAUSED');

      await a.request(v0 + 'subscriptions/' + schedSub.id + '/resume', {}, 200);
      assert.equal((await a.request(v0 + 'subscriptions/' + schedSub.id)).status, 'ACTIVE');

      const renewed = await a.request(
        v0 + 'subscriptions/' + schedSub.id + '/renew',
        { agreedPrice: 3200, includedUnits: 30, validityDays: 30 },
        201,
      );
      assert.equal(renewed.renewedFrom.id, schedSub.id);
      assert.equal(Number(renewed.agreedPrice), 3200);
      // Duplicate renewal blocked
      await a.request(v0 + 'subscriptions/' + schedSub.id + '/renew', {}, 409);

      await a.request(v0 + 'subscriptions/' + renewed.id + '/cancel', {}, 200);
      assert.equal((await a.request(v0 + 'subscriptions/' + renewed.id)).status, 'CANCELLED');

      // 2. Vendor Holiday cancels occurrences without deducting credits & extends prepaid expiry
      const beforeHol = await a.request(v0 + 'subscriptions/' + rahulSubId);
      const holDate = addDays(today, 6);
      const hol = await a.request(
        v0 + 'holidays',
        {
          holidayDate: holDate,
          name: 'Kitchen Maintenance Day',
          extendExpiry: true,
        },
        201,
      );
      assert.ok(hol.affectedSubscriptions >= 1);
      const afterHol = await a.request(v0 + 'subscriptions/' + rahulSubId);
      assert.equal(afterHol.effectiveEnd, addDays(beforeHol.effectiveEnd, 1));
      assert.equal(
        afterHol.mealBalance.remainingMeals,
        beforeHol.mealBalance.remainingMeals,
      );

      // 3. Migrated subscription (Phase 5 import) preserves OpeningBalance, allows configuring schedule & renewal
      const migCust = await a.request(
        v0 + 'customers',
        {
          mode: 'EXISTING',
          externalKey: 'mig-phase6-' + randomUUID(),
          name: 'Suresh Migrated',
          phone: '9123456782',
          email: 'suresh.mig@example.org',
          status: 'ACTIVE',
          defaultQuantity: 1,
          unitRate: 100,
          opening: {
            joinedOn: '2025-05-01',
            start: '2025-05-01',
            expiry: addDays(today, 5),
            totalUnits: 30,
            consumedUnits: 12,
            planAmount: 3000,
            previousPayments: [{ amount: 2500, reference: 'MIG-01' }],
          },
        },
        201,
      );
      const migSubs = await a.request(v0 + 'customers/' + migCust.id + '/subscriptions');
      assert.equal(migSubs.total, 1);
      const migSub = migSubs.items[0];
      assert.equal(migSub.isMigrated, true);
      assert.equal(migSub.mealBalance.remainingMeals, 18);
      assert.equal(migSub.isExpiring, true);

      // Attach Lunch schedule to migrated subscription without touching OpeningBalance or billedThroughAtOpening
      const configured = await a.request(
        v0 + 'subscriptions/' + migSub.id + '/schedule',
        {
          items: [{ slotName: 'Lunch', quantity: 1, unitRate: 100, weekdays: [1, 2, 3, 4, 5, 6, 7] }],
        },
        200,
        'PUT',
      );
      assert.equal(configured.hasSchedule, true);
      assert.equal(
        (await a.request(v0 + 'customers/' + migCust.id)).finance.outstanding,
        '500.00',
      );

      // 4. Menus: Weekly template + Daily override + Vegan/Veg/Non-Veg/Custom filtering
      const weekday = new Date(today + 'T00:00:00Z').getUTCDay() || 7;
      await a.request(
        v0 + 'menus/weekly',
        {
          slotName: 'Lunch',
          weekday,
          name: 'Standard Weekday Thali',
          items: [
            { name: 'Paneer Sabji & Roti', preference: 'VEG' },
            { name: 'Chicken Curry & Rice', preference: 'NON_VEG' },
            { name: 'Jain Dal Khichdi', preference: 'CUSTOM', customLabel: 'Jain' },
          ],
        },
        200,
        'PUT',
      );
      const dailyFallback = await a.request(v0 + 'menus/daily?date=' + today);
      const lunchSlot = dailyFallback.slots.find((s) => s.slot.name === 'Lunch');
      assert.equal(lunchSlot.source, 'WEEKLY_TEMPLATE');
      assert.equal(lunchSlot.items.length, 3);

      const vegOnly = await a.request(v0 + 'menus/daily?date=' + today + '&preference=VEG');
      assert.equal(vegOnly.slots.find((s) => s.slot.name === 'Lunch').items.length, 1);

      const dailySaved = await a.request(
        v0 + 'menus/daily',
        {
          slotName: 'Breakfast',
          serviceDate: today,
          name: 'Special Poha Morning',
          items: [{ name: 'Kanda Poha & Chai', preference: 'VEG' }],
        },
        200,
        'PUT',
      );
      const dailyAfterOverride = await a.request(v0 + 'menus/daily?date=' + today);
      assert.equal(
        dailyAfterOverride.slots.find((s) => s.slot.name === 'Breakfast').source,
        'DAILY',
      );
      await a.request(v0 + 'menus/daily/' + dailySaved.id, {}, 200, 'DELETE');

      // 5. Dashboard integration verifies active/paused/expiring counts, today prep counts & upcoming renewals
      const dash = await a.request(v0 + 'dashboard');
      assert.ok(dash.subscriptions.active >= 3);
      assert.ok(dash.subscriptions.expiring >= 1);
      assert.ok(dash.subscriptions.upcomingRenewals.some((r) => r.customerId === migCust.id));
      assert.ok(dash.todayStats.lunch >= 3);
      assert.ok(dash.todayStats.scheduled >= 4);

      // Verify cross-tenant RLS isolation on new tables
      assert.equal(
        await db.scoped(
          user,
          (tx) => tx.plan.count({ where: { id: lunchPlanId } }),
          ids[1],
        ),
        0,
      );
      assert.equal(
        await db.scoped(
          user,
          (tx) => tx.vendorHoliday.count({ where: { id: hol.id } }),
          ids[1],
        ),
        0,
      );
    },
  );
}

