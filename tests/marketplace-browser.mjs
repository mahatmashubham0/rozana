import assert from 'node:assert/strict';

export async function marketplaceScreens({ page, open, shot, fit, click }) {
  const ctx = page.context();
  const desktop = { width: 1360, height: 860 };
  const mobile = { width: 390, height: 844 };
  const main = page.getByRole('main');
  const dialog = page.getByRole('dialog');
  const location = page.getByRole('combobox', { name: 'Delivery location' });
  const select = () =>
    page.getByRole('button', { name: /^(Change|Select) location/ }).click();
  const images = async () =>
    page.evaluate(async () => {
      await Promise.all(
        [...document.querySelectorAll('main img')].map((i) => i.decode()),
      );
    });
  const network = [];
  page.on('request', (r) => {
    if (r.url().includes('/public/locations/nearby'))
      network.push(r.postData());
  });
  const robots = await page.request.get(process.env.WEB_ORIGIN + '/robots.txt');
  assert.match(await robots.text(), /Disallow: \/api\//);
  const map = await page.request.get(process.env.WEB_ORIGIN + '/sitemap.xml');
  const xml = await map.text();
  assert.match(xml, /become-a-vendor/);
  assert.doesNotMatch(xml, /customer|my-plans|account|milk/);
  await open('/');
  await location.waitFor();
  await images();
  await page.waitForTimeout(550);
  assert.equal(await main.locator('.m-card').count(), 3);
  assert.equal(await main.getByText('Coming soon', { exact: true }).count(), 2);
  assert.equal(
    await page.locator('meta[name="robots"]').getAttribute('content'),
    'index, follow',
  );
  assert.equal(network.length, 0);
  await shot('phase12-home');
  for (const width of [320, 360, 768, 820, 1024]) {
    await page.setViewportSize({ width, height: 844 });
    await fit();
  }
  await page.setViewportSize(mobile);
  await shot('phase12-home-mobile-viewport');
  await click('Open menu');
  assert.ok(
    await dialog.locator('[href="/register?role=customer"]').isVisible(),
  );
  await click('Close');
  await location.fill('999999');
  await page.getByText(/couldn’t find that area/).waitFor();
  await location.fill('452010');
  await page.getByRole('option', { name: /Vijay Nagar/ }).waitFor();
  await location.press('ArrowDown');
  await location.press('Enter');
  await page.waitForURL('**/tiffin');
  await page.getByText('No listings in Vijay Nagar, Indore yet').waitFor();
  await fit();
  await page.reload();
  await page.getByText('No listings in Vijay Nagar, Indore yet').waitFor();
  await select();
  await dialog.getByRole('combobox').fill('surat');
  await dialog.getByRole('option', { name: /Vesu/ }).waitFor();
  await page.waitForTimeout(220);
  await shot('phase12-location-mobile-viewport');
  await dialog.getByRole('option', { name: /Vesu/ }).click();
  await page.getByText('No listings in Vesu, Surat yet').waitFor();
  await page.setViewportSize(desktop);
  await select();
  await ctx.grantPermissions(['geolocation'], {
    origin: process.env.WEB_ORIGIN,
  });
  await ctx.setGeolocation({
    latitude: 22.75672,
    longitude: 75.89685,
    accuracy: 20,
  });
  await dialog.getByRole('button', { name: 'Use my current location' }).click();
  await dialog.getByText('Confirm a nearby area').waitFor();
  assert.deepEqual(JSON.parse(network.at(-1)), {
    latitude: 22.757,
    longitude: 75.897,
  });
  await dialog.getByRole('option', { name: /Vijay Nagar/ }).click();
  await page.getByText('No listings in Vijay Nagar, Indore yet').waitFor();
  await shot('phase12-area');
  await ctx.clearPermissions();
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'geolocation', {
      value: { getCurrentPosition: (_, fail) => fail({ code: 1 }) },
      configurable: true,
    });
  });
  await select();
  await dialog.getByRole('button', { name: 'Use my current location' }).click();
  await dialog.getByText(/Location unavailable/).waitFor();
  await click('Clear saved location');
  await main.getByText('Where do you need delivery?').waitFor();
  await click('Search services');
  await dialog.getByRole('searchbox').fill('dairy');
  await dialog.getByRole('link', { name: /Milk delivery/ }).click();
  await page.waitForURL('**/milk');
  await main.getByText('Coming soon').waitFor();
  assert.equal(await main.getByRole('button').count(), 0);
  await open('/explore');
  await images();
  await shot('phase12-explore');
  const filter = main.getByRole('searchbox');
  await filter.fill('lunch');
  assert.equal(await main.locator('.m-card').count(), 1);
  await filter.fill('laundry');
  await click('Clear search');
  await main.getByRole('link', { name: /RO water cans/ }).click();
  await page.waitForURL('**/water-can');
  await main.getByText('Coming soon').waitFor();
  await open('/become-a-vendor');
  await main.locator('[href="/register?role=vendor"]').waitFor();
  await open('/account');
  await page.waitForURL('**/login');
  await open('/my-plans');
  await page.waitForURL('**/login');
  console.log(
    'PASS Phase 12 guest browsing, location search, privacy, mobile layout and access control',
  );
}

export async function accountScreens({ page, open, click, fit }) {
  await open('/');
  await page.getByRole('button', { name: 'Profile menu' }).waitFor();
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'My plans' })
    .click();
  await page.waitForURL('**/my-plans');
  const navigation = page.getByRole('navigation', {
    name: 'Customer navigation',
  });
  await navigation
    .locator('[aria-current="page"]')
    .filter({ hasText: 'Meals' })
    .waitFor();
  assert.match(
    await page.locator('meta[name="robots"]').first().getAttribute('content'),
    /noindex/,
  );
  await click('Profile menu');
  await page
    .getByRole('dialog')
    .getByRole('link', { name: 'Profile & preferences' })
    .click();
  await page.waitForURL('**/account');
  await page.getByRole('button', { name: 'Save personal details' }).waitFor();
  await fit();
  await open('/customer');
  await page
    .getByRole('main')
    .getByText('Customer dashboard', { exact: true })
    .waitFor();
  console.log(
    'PASS Phase 12 shared signed-in marketplace, plans and account navigation',
  );
}
