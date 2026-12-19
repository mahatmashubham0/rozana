import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { setTimeout as delay } from 'node:timers/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function marketingScreens(browser) {
  const base = 'http://localhost:3393';
  const testApp = spawn(
    process.execPath,
    [
      '../node_modules/next/dist/bin/next',
      'start',
      '-H',
      '127.0.0.1',
      '-p',
      '3393',
    ],
    {
      cwd: 'frontend',
      stdio: 'inherit',
      env: {
        ...process.env,
        RAZONA_BROWSER_TEST: '1',
        NODE_ENV: 'production',
        WEB_ORIGIN: base,
        SITE_URL: base,
        NEXT_TELEMETRY_DISABLED: '1',
        MARKETING_ENABLED: 'true',
        GA4_ID: 'G-TEST123456',
        GTM_ID: 'GTM-TEST123',
        META_PIXEL_ID: '123456789101112',
        GOOGLE_ADS_ID: 'AW-1234567890',
        ADS_REQUEST_LABEL: 'TestRequest',
        ADS_REGISTRATION_LABEL: 'TestSignup',
        ADS_ACTIVATION_LABEL: 'TestActivated',
        ADS_PAYMENT_LABEL: 'TestPayment',
        CAMPAIGN_CODES: 'winter,local,news',
        SEARCH_CONSOLE_VERIFICATION: 'test-verification-only-123',
      },
    },
  );
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: 'block',
  });
  const tags = [];
  try {
    for (let i = 0; i < 80; i++) {
      if (testApp.exitCode !== null) throw Error('Consent test server stopped');
      if (
        await fetch(base + '/robots.txt')
          .then((r) => r.ok)
          .catch(() => false)
      )
        break;
      await delay(150);
    }
    await ctx.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.origin === base) return route.continue();
      tags.push([url.href, route.request().headers().referer]);
      return route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: '/* offline tag stub */',
      });
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(7000);
    page.on('pageerror', (e) => console.error('Consent page error', e.message));
    page.on('console', (m) => {
      if (m.type() === 'error')
        console.error('Consent console', m.text().slice(0, 150));
    });
    const click = (name) =>
      page.getByRole('button', { name, exact: true }).click();
    const path =
      base +
      '/campaign/weekly-lunch?utm_campaign=winter&utm_source=local&utm_term=test-person%40example.com&phone=9876543210';
    await page.goto(path);
    await page.getByRole('button', { name: 'Allow tracking' }).waitFor();
    assert.equal(
      await page
        .locator('meta[name="google-site-verification"]')
        .first()
        .getAttribute('content'),
      'test-verification-only-123',
    );
    if (process.env.SCREENSHOTS)
      await page.screenshot({
        path: join(
          process.env.SCREENSHOTS,
          'phase15-consent-mobile-viewport.png',
        ),
      });
    await click('Decline');
    await page.reload();
    await page.getByRole('button', { name: 'Cookie preferences' }).waitFor();
    assert.equal(tags.length, 0);
    assert.equal(await page.locator('iframe').count(), 0);
    await click('Cookie preferences');
    await click('Allow tracking');
    const iframe = page.locator('iframe[data-measurement]');
    await iframe.waitFor({ state: 'attached' });
    assert.equal(await iframe.getAttribute('sandbox'), 'allow-scripts');
    const frame = await (await iframe.elementHandle()).contentFrame();
    await frame.waitForFunction(() =>
      window.dataLayer?.some((e) => e.event === 'page_view'),
    );
    await page.evaluate(() => {
      for (const detail of [
        'subscription_request_submitted',
        'registration_completed',
        'subscription_activated',
        'payment_completed',
        'ignore-me',
        { email: 'secret@example.org' },
      ])
        window.dispatchEvent(new CustomEvent('campaign.event', { detail }));
    });
    await frame.waitForFunction(() =>
      window.dataLayer.some((e) => e.event === 'payment_completed'),
    );
    const collected = await frame.evaluate(() =>
      JSON.stringify([window.dataLayer, window.fbq.queue]),
    );
    assert.match(collected, /winter/);
    assert.match(collected, /weekly-lunch/);
    assert.match(collected, /AW-1234567890\/TestRequest/);
    assert.match(collected, /TestActivated/);
    assert.match(collected, /TestSignup/);
    assert.match(collected, /TestPayment/);
    assert.doesNotMatch(
      collected,
      /test-person|9876543210|ignore-me|secret@|utm_term|phone|@example/,
    );
    assert.equal(tags.length, 3);
    assert.ok(
      tags.every(
        ([src, ref]) =>
          !ref &&
          /^https:\/\/(www.googletagmanager.com|connect.facebook.net)\//.test(
            src,
          ),
      ),
    );
    await click('Cookie preferences');
    await click('Decline');
    await iframe.waitFor({ state: 'detached' });
    await page.goto(base + '/explore');
    assert.equal(tags.length, 3);
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }),
    );
    await page.evaluate(() =>
      localStorage.setItem('campaign.permission.v1', String(Date.now())),
    );
    await page.reload();
    await click('Cookie preferences');
    await page.getByText(/browser privacy signal/).waitFor();
    assert.equal(await page.locator('iframe').count(), 0);
    assert.equal(tags.length, 3);
    console.log(
      'PASS Phase 15 optional tags blocked until consent, anonymous events, campaign allowlist, Ads labels, withdrawal and privacy signal',
    );
  } finally {
    await ctx.close();
    testApp.kill();
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const b = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    await marketingScreens(b);
  } finally {
    await b.close();
  }
}
