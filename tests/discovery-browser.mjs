import { demoStores } from './storefront-fixtures.mjs';
import assert from 'node:assert/strict';
export async function discoveryScreens({ page, open, shot, fit, click }) {
  await demoStores();
  await open('/tiffin?city=indore&area=vijay-nagar');
  const cards = page.locator('.d-card');
  await cards.nth(3).waitFor();
  assert.match(await cards.first().innerText(), /Dakshin/);
  await page.evaluate(() =>
    Promise.all(
      [...document.querySelectorAll('.d-card img')].map((i) => i.decode()),
    ),
  );
  await shot('phase13-directory');
  await page.getByLabel('Sort vendors').selectOption('price');
  await cards.nth(3).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await click('Filters');
  const modal = page.getByRole('dialog');
  await modal.getByText('Weekly', { exact: true }).click();
  await modal.getByText('Lunch', { exact: true }).click();
  await page.waitForTimeout(240);
  await shot('phase13-filter-mobile-viewport');
  await click('Apply filters');
  await page.getByText(/2 kitchens/).waitFor();
  await page.reload();
  await page.getByText(/2 kitchens/).waitFor();
  await page.getByRole('searchbox', { name: 'Search vendors' }).fill('paneer');
  await page.getByText(/1 kitchen ·/).waitFor();
  await fit();
  await cards
    .getByRole('link', { name: 'Aangan Kitchen', exact: true })
    .click();
  await page.waitForURL('**/tiffin/indore/vijay-nagar/aangan-kitchen');
  await page.getByRole('heading', { name: 'Weekly menu' }).waitFor();
  await page.getByText(/Delivers to Vijay Nagar/).waitFor();
  await page
    .locator('.d-gallery img')
    .first()
    .evaluate((e) => e.decode());
  await shot('phase13-vendor-mobile-viewport');
  await click('Photo 2');
  await page.setViewportSize({ width: 1360, height: 860 });
  await click('Photo 1');
  await shot('phase13-storefront');
  await open('/');
  await page.getByRole('heading', { name: 'Recently viewed' }).waitFor();
  await page.getByRole('heading', { name: /Near Vijay Nagar/ }).waitFor();
  await page.evaluate(() => localStorage.clear());
  console.log(
    'PASS Phase 13 nearby listings, mobile filters, search, shareable URL, storefront and recently viewed',
  );
}
