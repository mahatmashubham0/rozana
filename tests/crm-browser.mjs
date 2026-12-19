import assert from 'node:assert/strict';

export async function crmScreens({ page, fill, click, shot, fit }) {
  const link = (name) => page.getByRole('link', { name, exact: true }).click();
  const label = (text) => page.getByText(text, { exact: true }).waitFor();
  await page
    .getByRole('navigation')
    .getByText('Customers', { exact: true })
    .click();
  await label('Add your first customer');
  await link('Add customer');
  await page.getByRole('button', { name: /Existing customer/ }).click();
  await fill('name', 'Meera Patel');
  await fill('phone', '9876543210');
  await fill('email', 'meera@example.org');
  await fill('area', 'Adajan');
  await fill('address', '14 Park Road, Surat');
  await fill('unitRate', '100');
  await page
    .locator('[name=notes]')
    .fill('Vegetarian meals · Leave at reception');
  await fill('joinedOn', '2025-04-01');
  await fill('start', '2025-04-01');
  await fill('expiry', '2025-04-30');
  await fill('totalUnits', '30');
  await fill('consumedUnits', '15');
  await fill('planAmount', '3000');
  await fill('amount0', '2000');
  await fill('paidOn0', '2025-04-02');
  await fill('reference0', 'RCPT-01');
  await label('₹1,000');
  await page.setViewportSize({ width: 390, height: 844 });
  await fit();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot('crm-onboarding');
  await click('Import customer');
  await label('15 meals remaining');
  await label('Previous payment');
  await shot('crm-profile');
  await click('Subscriptions');
  await label('Imported plan · 30 meals');
  await page.getByRole('main').getByRole('button', { name: 'Deliveries', exact: true }).click();
  await label('No deliveries recorded');
  await link('Edit customer');
  await page.locator('select[name=status]').selectOption('VACATION');
  await fill('unitRate', '110');
  await click('Save changes');
  await label('On vacation');
  await label('₹110');
  await click('Archive customer');
  await click('Confirm archive');
  await label('Archived');
  await label('Previous payment');
  await click('Restore customer');
  await click('Confirm restore');
  await label('On vacation');
  await link('All customers');
  await link('Add customer');
  await fill('name', 'Ravi Shah');
  await fill('phone', '9000000067');
  await fill('unitRate', '95');
  await fill('area', 'Vesu');
  await click('Save customer');
  await label('No payments recorded');
  await link('All customers');
  await label('Ravi Shah');
  await label('Meera Patel');
  await shot('crm-directory');
  await page.getByLabel('Search customers').fill('Meera');
  await page.getByText('Ravi Shah').waitFor({ state: 'hidden' });
  await page.getByRole('link', { name: 'Meera Patel' }).waitFor();
  await page.getByLabel('Search customers').fill('');
  await label('Ravi Shah');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('crm-mobile');
  await link('Meera Patel');
  await label('15 meals remaining');
  await fit();
  await page.setViewportSize({ width: 1440, height: 960 });
  console.log(
    'PASS CRM create, import, history, edit, archive, restore, search and mobile',
  );
}
export async function approveRequest({ page, click, shot }) {
  await page
    .getByRole('navigation')
    .getByText('Join requests', { exact: true })
    .click();
  await page.getByText('Link and approve', { exact: true }).waitFor();
  await shot('crm-requests');
  await click('Link and approve');
  await click('Confirm approval');
  await page.getByText('Customer connected.', { exact: true }).waitFor();
  await page
    .getByRole('navigation')
    .getByText('Customers', { exact: true })
    .click();
  await page.getByText('1–2 of 2', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'Meera Patel' }).click();
  await page.getByText(/Connected · browser.customer/).waitFor();
  assert.equal(
    await page.locator('.crm-plan strong').innerText(),
    '15 meals remaining',
  );
  console.log(
    'PASS vendor approval links existing customer without replacing history',
  );
}
