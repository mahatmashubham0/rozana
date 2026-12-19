import assert from 'node:assert/strict';

export async function seoScreens({ page, open, shot }) {
  const origin = process.env.WEB_ORIGIN;
  const read = async (path, status = 200) => {
    const r = await page.request.get(origin + path);
    assert.equal(r.status(), status, path);
    return r.text();
  };
  const xml = await read('/sitemap.xml');
  const city = '/tiffin/indore',
    area = city + '/vijay-nagar',
    store = area + '/orchid-kitchen';
  for (const path of ['/tiffin', city, area, store, '/about', '/blog'])
    assert.ok(xml.includes(path + '</loc>'), path + ' missing in sitemap');
  assert.doesNotMatch(
    xml,
    /aangan-kitchen|\/milk|\/water-can|\/customer|\/campaign\/|\/vendor\?|\/account|\/login/,
  );
  assert.doesNotMatch(
    await read('/'),
    /googletagmanager\.com|connect\.facebook\.net|data-measurement=/,
  );
  await read('/tracking/bridge', 404);
  await read('/tiffin/no-such-city', 404);
  await read('/tiffin/indore/missing-area', 404);
  await read('/tiffin/indore/vijay-nagar/unpublished-shop', 404);
  const plain = await page
    .context()
    .browser()
    .newContext({ javaScriptEnabled: false });
  try {
    const nojs = await plain.newPage();
    for (const path of ['/tiffin', city, area, store]) {
      const res = await nojs.goto(origin + path);
      assert.equal(res.status(), 200);
      assert.match(await nojs.locator('main').innerText(), /Orchid Kitchen/);
      assert.equal(await nojs.locator('main h1').count(), 1);
      assert.equal(
        await nojs.locator('meta[name="robots"]').getAttribute('content'),
        'index, follow',
      );
      assert.equal(
        new URL(
          await nojs.locator('link[rel="canonical"]').getAttribute('href'),
        ).pathname,
        path,
      );
      assert.ok(await nojs.locator('meta[property="og:image"]').count());
      const schema = await nojs
        .locator('script[type="application/ld+json"]')
        .evaluateAll((items) =>
          items.map((el) => JSON.parse(el.innerText || el.textContent)),
        );
      assert.ok(schema.some((o) => o['@type'] === 'BreadcrumbList'));
      if (path === store) {
        const service = schema.find((o) => o['@type'] === 'Service');
        assert.equal(service.name, 'Orchid Kitchen');
        assert.equal(+service.offers[0].price, 700);
        assert.ok(!service.aggregateRating);
      }
    }
  } finally {
    await plain.close();
  }
  await open('/tiffin?cadence=WEEKLY&slot=lunch');
  await page
    .locator('meta[name="robots"][content^="noindex"]')
    .first()
    .waitFor({ state: 'attached' });
  await open(city);
  await page.getByRole('heading', { name: 'Delivery areas' }).waitFor();
  await shot('phase15-city');
  await page.setViewportSize({ width: 390, height: 844 });
  await open(area);
  await page
    .getByRole('heading', { name: /Tiffin services in Vijay Nagar/ })
    .waitFor();
  await shot('phase15-area-mobile-viewport');
  await open('/campaign/weekly-lunch');
  await page.getByRole('link', { name: 'Find weekly lunch plans' }).waitFor();
  assert.match(
    await page.locator('meta[name="robots"]').first().getAttribute('content'),
    /noindex/,
  );
  await shot('phase15-campaign-mobile-viewport');
  await page.setViewportSize({ width: 1360, height: 860 });
  console.log(
    'PASS Phase 15 live-only sitemap, no-JS discovery, metadata, structured data, landing pages and HTTP 404s',
  );
}
