import { PrismaClient } from '@prisma/client';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

export async function demoStores() {
  const url = new URL(process.env.DATABASE_URL);
  if (
    process.env.NODE_ENV !== 'test' ||
    url.pathname !== '/auth_test' ||
    !/^\/tmp\/raz-auth\.[a-zA-Z0-9]+$/.test(url.searchParams.get('host'))
  )
    throw Error('Use disposable test PostgreSQL only.');
  const admin = new PrismaClient({ datasourceUrl: url.href });
  try {
    return await admin.$transaction(
      async (tx) => {
        const category = await tx.businessType.findUniqueOrThrow({
          where: { code: 'TIFFIN' },
        });
        const place = await tx.locality.findFirstOrThrow({
          where: { slug: 'vijay-nagar' },
        });
        const other = await tx.locality.findFirstOrThrow({
          where: { slug: 'vesu' },
        });
        const shops = [
          [
            'Aangan Kitchen',
            'paneer',
            'North Indian',
            'Paneer butter masala',
            'lunch',
            690,
            1.2,
          ],
          [
            'Dakshin Dabba',
            'dosa',
            'South Indian',
            'Masala dosa',
            'breakfast',
            490,
            0.6,
          ],
          [
            'Dum & Spice',
            'biryani',
            'Hyderabadi',
            'Chicken biryani',
            'dinner',
            980,
            3.4,
          ],
          [
            'Ghar Ki Rasoi',
            'gujarati',
            'Gujarati',
            'Dal and bhindi',
            'lunch',
            560,
            2.1,
          ],
        ];
        const stores = [];
        for (const [
          index,
          [name, pic, cuisine, dish, slot, price, km],
        ] of shops.entries()) {
          const slug = name.toLowerCase().replace(/[^a-z]+/g, '-');
          const { id: tenantId } = await tx.tenant.create({
            data: {
              businessName: 'Private ' + name,
              ownerName: 'Owner only',
              joinCode: 'DEMO' + randomUUID().slice(0, 8),
              phone: '999998000' + index,
              address: 'Private street',
              primaryTypeId: category.id,
            },
          });
          const { id: serviceId } = await tx.service.create({
            data: {
              tenantId,
              businessTypeId: category.id,
              name: 'Standard box',
              quantityStep: 1,
              unit: 'meal',
              baseRate: 90,
            },
          });
          const slots = {};
          for (const [name, startMinute] of [
            ['Breakfast', 480],
            ['Lunch', 750],
            ['Dinner', 1170],
          ]) {
            const row = await tx.serviceSlot.create({
              data: { tenantId, name, startMinute },
            });
            slots[name.toLowerCase()] = row.id;
          }
          await tx.storefront.create({
            data: {
              tenantId,
              name,
              slug,
              description:
                'Fresh ' +
                cuisine +
                ' meals prepared in small batches. Try our ' +
                dish.toLowerCase() +
                ' with seasonal sides.',
              cover: pic,
              gallery: [pic, index === 2 ? 'paneer' : 'gujarati'],
              searchTerms: cuisine + ' ' + dish,
              cuisines: [cuisine],
              paymentOptions: ['Cash', 'UPI'],
              localityId: place.id,
              latitude: place.latitude + km / 111.2,
              longitude: place.longitude,
              radiusMeters: 5000,
              isDemo: true,
              featured: index === 0,
              accepting: true,
              menu: [
                'Monday',
                'Tuesday',
                'Wednesday',
                'Thursday',
                'Friday',
                'Saturday',
              ].map((day, i) => ({
                day,
                slot,
                items: [dish, i % 2 ? 'Cucumber salad' : 'Fresh chutney'],
              })),
              policies: {
                skip: 'Request by 8 am on the delivery day.',
                pause: 'Contact the kitchen before taking leave.',
                renewal: 'Renew after the final credit.',
              },
              faqs: [
                {
                  question: 'How is the food packed?',
                  answer: 'Each meal arrives in a sealed reusable box.',
                },
              ],
            },
          });
          await tx.storeCoverage.createMany({
            data: [place, other].map((l) => ({ tenantId, localityId: l.id })),
          });
          const plans = [];
          for (const monthly of [false, true]) {
            const plan = await tx.plan.create({
              data: {
                tenantId,
                name: monthly ? 'Monthly combo' : 'Weekly ' + slot,
                price: monthly ? price * 6 : price,
                deliveryDays: [1, 2, 3, 4, 5, 6],
                cadence: monthly ? 'MONTHLY' : 'WEEKLY',
                pricing: 'PREPAID_UNITS',
                billingFrequency: 'ONE_TIME',
                includedUnits: monthly ? 48 : 6,
                validityDays: monthly ? 28 : 7,
                businessTypeId: category.id,
                mealPreference: index === 2 ? 'NON_VEG' : 'VEG',
              },
            });
            for (const key of monthly
              ? [slot, slot === 'dinner' ? 'lunch' : 'dinner']
              : [slot])
              await tx.planItem.create({
                data: {
                  tenantId,
                  planId: plan.id,
                  slotId: slots[key],
                  serviceId,
                  quantity: 1,
                  credits: 1,
                  unitRate: 90,
                },
              });
            await tx.listedPlan.create({
              data: {
                tenantId,
                planId: plan.id,
                product: dish,
                approvedAt: new Date(),
              },
            });
            plans.push(plan);
          }
          await tx.storefront.update({
            where: { tenantId },
            data: { status: 'PUBLISHED', approvedAt: new Date() },
          });
          stores.push({ tenantId, slug, plans });
        }
        return stores;
      },
      { timeout: 15000 },
    );
  } finally {
    await admin.$disconnect();
  }
}

export async function checkShops(request) {
  const stores = await demoStores();
  const admin = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
  const base = 'public/vendors?category=tiffin&city=indore&area=vijay-nagar';
  const path = 'public/vendors/tiffin/indore/vijay-nagar/aangan-kitchen';
  try {
    const nearby = await request(base);
    assert.equal(nearby.total, 4);
    assert.deepEqual(
      nearby.items.map((i) => i.slug),
      ['dakshin-dabba', 'aangan-kitchen', 'ghar-ki-rasoi', 'dum-spice'],
    );
    assert.equal(
      (await request(base + '&limit=2&page=2&sort=price')).items[0].slug,
      'aangan-kitchen',
    );
    assert.equal(
      (
        await request(
          base + '&q=Paneer&diet=VEG&slot=lunch&min=400&max=800&cadence=WEEKLY',
        )
      ).total,
      1,
    );
    assert.equal(
      (await request(base + '&slot=dinner&cadence=WEEKLY&diet=VEG')).total,
      0,
    );
    assert.equal((await request(base + '&km=1')).total, 1);
    assert.equal((await request(base + '&rating=4')).total, 0);
    assert.equal(
      (await request('public/vendors?city=surat&area=vesu')).total,
      0,
    );
    assert.equal((await request('public/vendors?category=milk')).total, 0);
    for (const tail of [
      'limit=25',
      'km=1',
      'city=surat',
      'sort=random',
      'tenantId=abc',
      'min=3&max=1',
      'page=-1',
    ])
      await request('public/vendors?' + tail, null, 400);
    const detail = await request(path);
    assert.equal(detail.offers.length, 2);
    assert.equal(detail.coverage.length, 1);
    assert.equal(detail.menu.length, 6);
    assert.doesNotMatch(
      JSON.stringify([detail, nearby]),
      /Private|joinCode|ownerName|phone|tenantId|storeKey|customerId|latitude|longitude|unitRate|deliveryId/,
    );
    await request(path.replace('indore', 'surat'), null, 404);
    const { tenantId, plans } = stores[0];
    await admin.plan.update({
      where: { id: plans[1].id },
      data: { archivedAt: new Date() },
    });
    assert.equal((await request(path)).offers.length, 1);
    for (const status of ['PAUSED', 'DRAFT', 'SUSPENDED']) {
      await admin.storefront.update({ where: { tenantId }, data: { status } });
      await request(path, null, 404);
    }
    await admin.storefront.update({
      where: { tenantId },
      data: { status: 'PUBLISHED' },
    });
    await admin.tenant.update({
      where: { id: tenantId },
      data: { archivedAt: new Date() },
    });
    await request(path, null, 404);
  } finally {
    for(const {tenantId,slug} of stores)await admin.storefront.update({
      where: {tenantId},
      data: {status:'PAUSED',slug:'api-test-'+slug},
    });
    await admin.$disconnect();
  }
}
