import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { seoScreens } from './seo-browser.mjs';

export async function checkoutScreens({
  page,
  open,
  fill,
  click,
  shot,
  submit,
  password,
}) {
  const ctx = page.context();
  const api = async (path, body, method = body ? 'POST' : 'GET') => {
    const r = await page.request.fetch(
      process.env.WEB_ORIGIN + '/api/' + path,
      { method, headers: { origin: process.env.WEB_ORIGIN }, data: body },
    );
    const data = await r.json();
    assert.ok(r.ok(), path + ' ' + JSON.stringify(data).slice(0, 160));
    return data;
  };
  const button = (name) => page.getByRole('button', { name, exact: true });
  const link = (name) => page.getByRole('link', { name, exact: true });
  await api('auth/register', {
    name: 'Ritu Kapoor',
    email: 'orchid-owner@example.org',
    role: 'VENDOR',
    password,
  });
  await api('onboarding/vendor', {
    name: 'Ritu Kapoor',
    businessName: 'Orchid Kitchen',
    phone: '8873000051',
    city: 'Indore',
    address: '17 Lake Road',
    serviceType: 'TIFFIN',
  });
  const tenant = (await api('auth/me')).workspaces[0].id;
  const root = 'vendors/' + tenant + '/';
  await api(root + 'plans', {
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
  });
  const portal = '/vendor?tenant=' + tenant + '&view=marketplace';
  await open(portal);
  await page.getByLabel('Cuisines').fill('North Indian, Punjabi');
  await page
    .getByLabel('Description')
    .fill(
      'Fresh seasonal sabzi, soft rotis, dal and fragrant rice delivered for lunch.',
    );
  await page
    .getByLabel('Operating hours')
    .fill('Monday to Sunday, 10 am to 3 pm');
  await page
    .getByLabel('Kitchen locality')
    .selectOption({ label: 'Vijay Nagar, Indore' });
  await page
    .getByLabel('Cover banner')
    .setInputFiles('frontend/public/market/paneer.webp');
  await button('Remove cover').waitFor();
  await page.getByRole('checkbox', { name: /Weekly lunch/ }).check();
  await page.getByRole('checkbox', { name: /I approve/ }).check();
  await click('Preview');
  await click('Close preview');
  await click('Publish storefront');
  await button('Unpublish').waitFor();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await shot('phase14-settings');
  const owner = await ctx.cookies();
  await ctx.clearCookies();
  await seoScreens({ page, open, shot });
  await open('/tiffin?city=indore&area=vijay-nagar&q=Orchid');
  await link('Orchid Kitchen').click();
  await click('Compare');
  await link('Compare (1)').waitFor();
  await open('/tiffin/indore/vijay-nagar/aangan-kitchen');
  await link('Compare (1)').first().waitFor();
  await button('Compare').first().click();
  await link('Compare (2)').first().click();
  const plans = page.locator('.d-plan');
  const orchid = plans.filter({ hasText: 'Orchid Kitchen' });
  await plans.filter({ hasText: 'Aangan Kitchen' }).waitFor();
  await orchid.waitFor();
  await shot('phase14-comparison');
  await orchid.getByRole('link', { name: 'Review plan' }).click();
  await page
    .getByRole('dialog')
    .getByRole('link', { name: 'Create customer account' })
    .click();
  await page.waitForURL('**/register?role=customer');
  await fill('name', 'Rashi Gupta');
  await fill('email', 'orchid-customer@example.org');
  await fill('password', password);
  await submit();
  await page.waitForURL('**/onboarding/customer');
  await fill('phone', '8873000052');
  await fill('address', '41 Lotus Road');
  await fill('city', 'Indore');
  await submit();
  await page.waitForURL(
    (url) =>
      url.pathname.endsWith('orchid-kitchen') && url.searchParams.has('plan'),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByLabel('Delivery address')
    .fill('41 Lotus Road, Vijay Nagar, Indore');
  await page.getByRole('checkbox', { name: /I confirm/ }).check();
  await page.getByRole('dialog').evaluate((el) => (el.scrollTop = 0));
  await shot('phase14-checkout-mobile-viewport');
  await click('Submit subscription request');
  await page.getByText('Request submitted').waitFor();
  await click('Close request');
  await page.getByRole('button', { name: /Save to favourites/ }).click();
  await page.getByRole('button', { name: /Remove from favourites/ }).waitFor();
  await open('/favourites');
  await link('Orchid Kitchen').waitFor();
  await page.getByText('Delivers to this area').waitFor();
  await shot('phase14-favourites-mobile-viewport');
  const customer = await ctx.cookies();
  await ctx.clearCookies();
  await ctx.addCookies(owner);
  const request = (await api(root + 'customers/requests')).items[0];
  await api(
    root + 'customers/requests/' + request.id + '/approve',
    { create: true },
    'PATCH',
  );
  await page.setViewportSize({ width: 1360, height: 860 });
  await open(portal);
  await button('Approve subscription').waitFor();
  await shot('phase14-inbox-viewport');
  await click('Approve subscription');
  await page
    .getByRole('status')
    .filter({ hasText: 'Subscription created' })
    .waitFor();
  await ctx.clearCookies();
  await ctx.addCookies(customer);
  await open('/my-plans');
  await page.getByText(/Subscription requests/).click();
  await page.locator('.d-history').getByText('APPROVED').waitFor();
  await shot('phase14-approved');
  const path = 'marketplace/outcomes/' + tenant;
  const activated = await api(path);
  assert.equal(activated.subscriptions.length, 1);
  assert.equal(activated.payments.length, 0);
  await ctx.clearCookies();
  await ctx.addCookies(owner);
  const receipt = await api(
    root + 'accounts/' + activated.subscriptions[0].id + '/payments',
    {
      amountPaise: 70000,
      method: 'UPI',
      reference: randomUUID().toUpperCase(),
      operationKey: randomUUID(),
    },
  );
  await ctx.clearCookies();
  await ctx.addCookies(customer);
  assert.equal((await api(path)).payments.length, 0);
  await ctx.clearCookies();
  await ctx.addCookies(owner);
  const payment = await api(root + 'installments/' + receipt.id + '/verify', {
    successful: true,
  });
  await ctx.clearCookies();
  await ctx.addCookies(customer);
  const posted = await api(path);
  assert.equal(posted.payments.length, 1);
  assert.equal(posted.payments[0].id, payment.paymentId);
  assert.deepEqual(Object.keys(posted.payments[0]).sort(), ['createdAt', 'id']);
  console.log(
    'PASS Phase 15 customer-only activation and payment outcomes after verification',
  );
  await ctx.clearCookies();
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  console.log(
    'PASS Phase 14 publish, compare, register and resume checkout, favourite, approve and view plan',
  );
}
