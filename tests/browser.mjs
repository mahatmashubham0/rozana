import { marketplaceScreens, accountScreens } from './marketplace-browser.mjs';
import { marketingScreens } from './marketing-browser.mjs';
import { checkoutScreens } from './checkout-browser.mjs';
import { discoveryScreens } from './discovery-browser.mjs';
import { crmScreens, approveRequest } from './crm-browser.mjs';
import { subscriptionScreens } from './subscriptions-browser.mjs';
import { chromium } from 'playwright-core';
import { execFileSync, spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createApi } from '../backend/dist/main.js';
import { digest } from '../backend/dist/auth/services/sessions.service.js';
import { join } from 'node:path';
import assert from 'node:assert/strict';

if (
  process.env.NODE_ENV !== 'test' ||
  !process.env.APP_DATABASE_URL?.includes('/auth_test?host=/tmp/raz-auth.')
)
  throw Error('Only run through tests/check-auth.sh');
const api = await createApi();
await api.listen(3391, '127.0.0.1');
const serverErrors = [];
// These scenarios share one loopback IP. Leave enough room for the next
// navigation burst when the API reports less than half its read quota.
const identityReads = [];
let remaining, limit;
async function paceBrowser() {
  if (remaining == null || remaining >= limit / 2) return;
  const target = identityReads.at(-Math.ceil(limit / 2));
  if (!target) return;
  const delay = target + 61_000 - Date.now();
  if (delay > 0) {
    console.log(
      'Waiting for the session lookup quota',
      remaining,
      'remaining,',
      Math.ceil(delay / 1000),
      'seconds',
    );
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}
// Server-rendered API requests are not visible to the Playwright page.
api.getHttpServer().on('request', (req, res) => {
  res.on('finish', () => {
    if (req.url === '/api/auth/me' && res.hasHeader('x-ratelimit-remaining')) {
      identityReads.push(Date.now());
      remaining = Number(res.getHeader('x-ratelimit-remaining'));
      limit = Number(res.getHeader('x-ratelimit-limit'));
    }
    if (res.statusCode === 429 || res.statusCode >= 500) {
      const entry = [res.statusCode, req.method, req.url.split('?')[0]];
      serverErrors.push(entry);
      console.error('API error', ...entry, {
        remaining,
        limit,
        reads: identityReads.length,
        retryAfter: res.getHeader('retry-after'),
      });
    }
  });
});
const web = spawn(
  process.execPath,
  [
    '../node_modules/next/dist/bin/next',
    'start',
    '-p',
    '3390',
    '-H',
    '127.0.0.1',
  ],
  {
    cwd: 'frontend',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      API_ORIGIN: 'http://127.0.0.1:3391',
      NEXT_TELEMETRY_DISABLED: '1',
    },
    stdio: 'inherit',
  },
);
let browser, page;
try {
  for (let i = 0; i < 100; i++) {
    if (web.exitCode !== null) throw Error('Web server stopped');
    if (
      await fetch('http://127.0.0.1:3390/login')
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await new Promise((r) => setTimeout(r, 100));
  }
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const ctx = await browser.newContext({
    viewport: { width: 1360, height: 860 },
  });
  page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('Page error', e.message));
  page.on('response', (r) => {
    if (r.status() >= 400)
      console.log('HTTP', r.status(), new URL(r.url()).pathname);
  });
  page.setDefaultTimeout(10000);
  const open = (path) => page.goto(process.env.WEB_ORIGIN + path);
  const fill = (key, value) => page.locator('#' + key).fill(value);
  const click = (name) =>
    page.getByRole('button', { name, exact: true }).click();
  const submit = () => page.locator('button[type=submit]').click();
  const password = 'a lengthy passphrase';
  const email = 'browser.customer@example.org';
  await page.goto('http://127.0.0.1:3391/api/docs');
  await page.locator('.swagger-ui .info').waitFor();
  await open('/vendor');
  await page.waitForURL('**/login');
  if (process.env.SCREENSHOTS)
    await page.screenshot({ path: process.env.SCREENSHOTS + '/login.png' });
  let invitation, qrFile;
  const fit = async () =>
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      'Page overflow at ' + page.url(),
    );
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    await fit();
    const phone = name.startsWith('phase9-') && name.endsWith('-mobile');
    if (phone)
      await page
        .locator('#vendor-area')
        .evaluate((el) =>
          el.scrollIntoView({ block: 'start', behavior: 'instant' }),
        );
    if (process.env.SCREENSHOTS)
      await page.screenshot({
        path: join(process.env.SCREENSHOTS, name + '.png'),
        fullPage: !phone && !name.endsWith('-viewport'),
        animations: 'disabled',
      });
  };
  await marketingScreens(browser);
  await marketplaceScreens({ page, open, shot, fit, click });
  await discoveryScreens({ page, open, shot, fit, click });
  await checkoutScreens({ page, open, fill, click, shot, submit, password });
  for (const vendor of [true, false]) {
    const name = vendor ? 'Asha Shah' : 'Meera Patel';
    if (vendor) {
      await open('/register');
      await click('Vendor');
    } else {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(invitation);
      await click('Create customer account');
      await page.waitForURL('**/register?role=customer');
      assert.equal(
        await page
          .getByRole('button', { name: 'Customer', exact: true })
          .getAttribute('aria-pressed'),
        'true',
      );
    }
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await fill('name', name);
    await fill('email', vendor ? 'browser.vendor@example.org' : email);
    await fill('password', password);
    await submit();
    await page.waitForURL('**/onboarding/' + (vendor ? 'vendor' : 'customer'));
    if (vendor) {
      await fill('businessName', 'Saffron Tiffin');
      assert.ok(await page.getByRole('radio', { name: 'Milk' }).isDisabled());
    }
    await fill('phone', '9876543210');
    await fill('address', '10 Park Road');
    await fill('city', 'Surat');
    await submit();
    await page
      .getByText(vendor ? 'Vendor dashboard' : 'Customer dashboard', {
        exact: true,
      })
      .filter({ visible: true })
      .waitFor();
    assert.ok(
      (await ctx.cookies()).filter(
        (c) => c.httpOnly && ['access', 'refresh'].includes(c.name),
      ).length === 2,
    );
    if (vendor) {
      await page.evaluate(() => document.fonts.ready);
      await page.setViewportSize({ width: 1440, height: 960 });
      await shot('vendor-dashboard');
      await click('Toggle sidebar');
      await page.locator('.vendor-ui.compact').waitFor();
      await click('Toggle sidebar');
      const loaded = page.waitForResponse(
        (r) => r.url().includes('/revenue?') && r.status() === 200,
      );
      await page.getByLabel('Revenue period').selectOption('30');
      await loaded;
      await page.getByLabel('Revenue period').selectOption('custom');
      await page.locator('[name="from"]').fill('2020-02-02');
      await click('Apply');
      await page
        .getByRole('alert')
        .filter({ hasText: '366-day period' })
        .waitFor();
      await page.reload();
      await page.getByText('No financial activity yet').waitFor();
      await page.setViewportSize({ width: 390, height: 844 });
      await shot('vendor-mobile');
      await click('Open navigation');
      await page.getByRole('navigation').getByText('Business profile').click();
      await page.locator('#businessName').waitFor();
      await fit();
      await page.setViewportSize({ width: 1440, height: 960 });
      await fill('area', 'Adajan');
      await fill('upiId', 'saffron@bank');
      await page.locator('input[type=file]').setInputFiles({
        name: 'icon.png',
        mimeType: 'image/png',
        buffer: await page.locator('.v-promo > svg').screenshot(),
      });
      await page.getByAltText('Business logo').waitFor();
      await click('Save profile');
      await page.getByText('Changes saved').waitFor();
      await page.reload();
      await page.getByAltText('Business logo').waitFor();
      assert.equal(await page.locator('#area').inputValue(), 'Adajan');
      await shot('vendor-profile');
      await page.getByRole('navigation').getByText('Meal policies').click();
      await page.getByLabel('Skip policy').selectOption('LOCAL_CLOCK');
      await fill('dinnerCutoff', '15:00');
      await fill('maxLeaveDays', '7');
      await page
        .getByLabel('Subscription extension')
        .selectOption('PER_LEAVE_DAY');
      await fill('extensionLimitDays', '14');
      await click('Save settings');
      await page.getByText('Changes saved').waitFor();
      await page.reload();
      await page.locator('#dinnerCutoff').waitFor();
      assert.equal(await page.locator('#dinnerCutoff').inputValue(), '15:00');
      await shot('vendor-settings');
      await page.getByRole('navigation').getByText('Invitations').click();
      await page.locator('canvas').waitFor();
      await shot('vendor-invitation');
      const download = page.waitForEvent('download');
      await click('Download QR code');
      invitation = await page.locator('.v-copy span').innerText();
      assert.equal(
        (await download).suggestedFilename(),
        invitation.split('/').pop() + '.png',
      );
      qrFile = await (await download).path();
      await crmScreens({ page, fill, click, shot, fit });
      await click('Account menu');
      await page.getByText('Manage sessions').waitFor();
      console.log(
        'PASS browser dashboard, mobile drawer, filters, logo, profile, settings, QR download',
      );
    } else {
      await page.waitForFunction(
        (code) => document.querySelector('#joinCode')?.value === code,
        invitation.split('/').pop(),
      );
      await page.locator('#joinCode').fill('');
      await page.getByLabel('Invitation QR image').setInputFiles(qrFile);
      await page.waitForFunction(
        (code) => document.querySelector('#joinCode')?.value === code,
        invitation.split('/').pop(),
      );
      await click('Request connection');
      await page
        .getByRole('main')
        .getByText('PENDING', { exact: true })
        .waitFor();
      await fit();
      console.log(
        'PASS browser invitation, customer prefill, and pending request',
      );
    }
    await ctx.clearCookies({ name: 'access' });
    await open('/sessions');
    await page.getByText('This device').waitFor();
    await click('Sign out');
    await page.waitForURL('**/login');
    console.log(
      'PASS browser onboarding, redirect, automatic refresh and logout',
      name,
    );
  }
  await open('/login');
  await fill('email', 'browser.vendor@example.org');
  await fill('password', password);
  await submit();
  await click('Open notifications, 1 unread');
  await page.getByText('New connection request').waitFor();
  await fit();
  await click('Mark all read');
  await page.getByText('0 unread', { exact: true }).waitFor();
  await page.reload();
  await page.getByText('0 unread', { exact: true }).waitFor();
  await page.setViewportSize({ width: 1280, height: 860 });
  await approveRequest({ page, click, shot });
  const tenant = new URL(page.url()).searchParams.get('tenant');
  execFileSync('psql', [
    '-X',
    '-v',
    'ON_ERROR_STOP=1',
    '-d',
    'auth_test',
    '-v',
    'tenant=' + tenant,
    '-f',
    'tests/vendor-fixtures.sql',
  ]);
  await page.getByRole('navigation').getByText('Overview').click();
  await page.getByRole('img', { name: 'Daily revenue and payments' }).waitFor();
  await page.getByText('Daily amounts').click();
  await page.getByRole('cell', { name: '₹3,000', exact: true }).waitFor();
  await page.getByRole('cell', { name: '₹5,000', exact: true }).waitFor();
  await fit();
  await click('Account menu');
  await click('Sign out');
  await page.waitForURL('**/login');
  console.log(
    'PASS browser inbox persistence, chart and daily amounts on isolated fixtures',
  );
  await open('/forgot-password');

  await fill('email', email);
  await submit();
  await page.getByText('Check your inbox').waitFor();
  const mailFile = join(process.env.MAIL_DIR, digest(email) + '.txt');
  let message;
  for (let i = 0; i < 40; i++) {
    try {
      message = await readFile(mailFile, 'utf8');
      break;
    } catch (err) {
      if (err?.code !== 'ENOENT' || i === 39) throw err;
      await new Promise((r) => setTimeout(r, 50));
    }
  }
  const link = message.match(/https?:\/\/\S+/)[0];
  await page.goto(link);
  await fill('password', password + '2');
  await fill('confirm', password + '2');
  await submit();
  await page.getByRole('heading', { name: 'Password updated' }).waitFor();
  await open('/login');
  await fill('email', email);
  await fill('password', password + '2');
  await submit();
  await page
    .getByRole('main')
    .getByText('Customer dashboard', { exact: true })
    .waitFor();
  await open('/vendor');
  await page.waitForURL('**/customer');
  console.log(
    'PASS browser recovery, new password sign-in and protected dashboard',
  );
  await accountScreens({ page, open, click, fit });
  await paceBrowser();
  await subscriptionScreens({
    paceBrowser,
    page,
    open,
    fill,
    click,
    submit,
    shot,
    fit,
    password,
    customerEmail: email,
  });
  console.log(
    'Browser session lookups',
    identityReads.length,
    'remaining',
    remaining,
  );
  assert.deepEqual(
    serverErrors,
    [],
    'Unexpected API rate limits or server failures',
  );
} catch (error) {
  if (page)
    console.error(
      'Current path',
      new URL(page.url()).pathname,
      await page
        .locator('body')
        .innerText()
        .catch(() => ''),
    );
  throw error;
} finally {
  await browser?.close();
  web.kill();
  await api.close();
}
