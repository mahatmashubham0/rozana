import assert from 'node:assert/strict';

function istToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function addDays(dateStr, days) {
  return new Date(Date.parse(dateStr + 'T00:00:00Z') + days * 86400000)
    .toISOString()
    .slice(0, 10);
}

async function signOut(page, click) {
  const acct = page.getByRole('button', { name: 'Account menu', exact: true });
  if (await acct.isVisible().catch(() => false)) {
    await acct.click();
  }
  await click('Sign out');
  await page.waitForURL('**/login');
}

async function signIn(page, fill, submit, email, pass) {
  await fill('email', email);
  await fill('password', pass);
  await submit();
}

async function setSlotPressed(page, slotName, want) {
  const btn = page.getByRole('button', { name: slotName, exact: true }).first();
  await btn.waitFor();
  const pressed = (await btn.getAttribute('aria-pressed')) === 'true';
  if (pressed !== want) await btn.click();
}

export async function subscriptionScreens({
  paceBrowser,
  page,
  open,
  fill,
  click,
  submit,
  shot,
  fit,
  password,
  customerEmail,
}) {
  const today = istToday();
  const skipDate = addDays(today, 2);
  const extraDate = addDays(today, 3);
  const holidayDate = addDays(today, 6);

  // 1. Switch from currently signed-in customer session to Saffron Tiffin vendor
  await paceBrowser();
  await signOut(page, click);
  await signIn(page, fill, submit, 'browser.vendor@example.org', password);
  await page.waitForURL('**/vendor**');
  await page.getByText('Saffron Tiffin', { exact: true }).waitFor();
  await fit();

  const nav = (label) =>
    page.locator('button.v-nav').filter({ hasText: label }).first().click();

  // The CRM restoration test deliberately preserved Meera's vacation. Resume service for this run.
  await nav('Customers');
  await page.getByRole('link', { name: 'Meera Patel' }).click();
  await page.getByRole('link', { name: 'Edit customer' }).click();
  await page.locator('select[name=status]').selectOption('ACTIVE');
  await click('Save changes');
  await page.getByRole('link', { name: 'Edit customer' }).waitFor();

  // 2. Configure Meal Policies (cutoff + PER_SKIPPED_SLOT extension + approval leave)
  await nav('Meal policies');
  await page.getByText('Business time zone', { exact: true }).waitFor();
  await page.getByLabel('Skip policy').selectOption('LOCAL_CLOCK');
  await page.locator('[name="clockMinute"]').fill('00:05');
  await page.locator('[name="daysBefore"]').fill('0');
  await page.getByLabel('Leave policy').selectOption('APPROVAL_REQUIRED');
  await page
    .getByLabel('Subscription extension')
    .selectOption('PER_SKIPPED_SLOT');
  await page.locator('[name="extensionLimitDays"]').fill('15');
  await click('Save settings');
  await page.getByText(/saved/i).first().waitFor();
  await fit();

  // 3. Create Prepaid Lunch Plan + Custom Jain Combined Plan
  await nav('Meal plans');
  await page.getByRole('link', { name: 'New plan', exact: true }).click();
  await page.locator('[name="planName"]').fill('Monthly Veg Lunch (30)');
  await page.getByLabel('Plan cadence').selectOption('MONTHLY');
  await page.getByLabel('Pricing model').selectOption('PREPAID_UNITS');
  await page.getByLabel('Billing frequency').selectOption('ONE_TIME');
  await page.locator('[name="planPrice"]').fill('3000');
  await page.locator('[name="includedUnits"]').fill('30');
  await page.locator('[name="validityDays"]').fill('30');
  await page.getByLabel('Meal preference').selectOption('VEG');
  await setSlotPressed(page, 'Breakfast', false);
  await setSlotPressed(page, 'Lunch', true);
  await setSlotPressed(page, 'Dinner', false);
  await click('Create plan');
  await page.getByText('Monthly Veg Lunch (30)', { exact: true }).waitFor();

  await page.getByRole('link', { name: 'New plan', exact: true }).click();
  await page.locator('[name="planName"]').fill('Custom Jain Combo');
  await page.getByLabel('Plan cadence').selectOption('CUSTOM');
  await page.getByLabel('Pricing model').selectOption('FIXED_PERIOD');
  await page.getByLabel('Billing frequency').selectOption('WEEKLY');
  await page.locator('[name="planPrice"]').fill('2400');
  await page.locator('[name="validityDays"]').fill('15');
  await page.getByLabel('Meal preference').selectOption('CUSTOM');
  await page
    .locator('[name="customPreference"]')
    .fill('Jain (No Onion/Garlic)');
  await setSlotPressed(page, 'Breakfast', true);
  await setSlotPressed(page, 'Lunch', false);
  await setSlotPressed(page, 'Dinner', true);
  await click('Create plan');
  await page.getByText('Custom Jain Combo', { exact: true }).waitFor();
  await page.getByText('Monthly Veg Lunch (30)', { exact: true }).waitFor();
  await fit();
  await shot('phase6-plans');

  // 4. Assign Subscription to linked customer Meera Patel & exercise Pause/Resume/Skip
  await nav('Subscriptions');
  await page
    .getByRole('link', { name: 'Assign subscription', exact: true })
    .click();

  const custSelect = page.locator('select[aria-label="Customer"]');
  await custSelect.waitFor();
  const custOptions = await custSelect
    .locator('option')
    .evaluateAll((opts) =>
      opts.map((o) => ({ value: o.value, text: o.textContent ?? '' })),
    );
  const meeraOpt = custOptions.find((o) =>
    o.text.includes('Meera Patel'),
  )?.value;
  assert.ok(
    meeraOpt,
    'Expected Meera Patel in customer selector, got: ' +
      JSON.stringify(custOptions),
  );
  await custSelect.selectOption(meeraOpt);

  const planSelect = page.locator('select[aria-label="Plan template"]');
  const lunchPlanOpt = await planSelect
    .locator('option')
    .evaluateAll((opts) => {
      const p = opts.find((o) =>
        o.textContent?.includes('Monthly Veg Lunch (30)'),
      );
      return p ? p.value : '';
    });
  assert.ok(lunchPlanOpt, 'Expected Monthly Veg Lunch (30) in plan selector');
  await planSelect.selectOption(lunchPlanOpt);
  assert.equal(await page.locator('[name="agreedPrice"]').inputValue(), '3000');
  assert.equal(await page.locator('[name="includedUnits"]').inputValue(), '30');

  await click('Assign subscription');

  // Wait for detail view or open Meera Patel row if redirected to list
  const pauseBtn = page.getByRole('button', { name: 'Pause', exact: true });
  const rowLink = page
    .locator('.sub-table-row')
    .filter({ hasText: 'Meera Patel' })
    .getByRole('link', { name: 'Meera Patel' })
    .first();
  await Promise.race([pauseBtn.waitFor(), rowLink.waitFor()]);
  if (!(await pauseBtn.isVisible())) {
    await rowLink.click();
    await pauseBtn.waitFor();
  }

  await pauseBtn.click();
  await page.getByRole('button', { name: 'Resume', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await pauseBtn.waitFor();

  await page.getByRole('button', { name: 'Skip meals', exact: true }).click();
  await page.locator('[name="skipFrom"]').fill(skipDate);
  await page.locator('[name="skipTo"]').fill(skipDate);
  await page.locator('[name="skipReason"]').fill('Weekend family travel');
  await click('Confirm skip');
  await page.getByText('SKIPPED', { exact: true }).first().waitFor();
  await fit();
  await shot('phase6-subscriptions');
  const account = page
    .getByRole('region', { name: 'Subscription account' })
    .first();
  await account.getByRole('button', { name: 'Payments', exact: true }).click();
  await account.locator('[name=amount]').fill('1500');
  await account.locator('[name=reference]').fill('DEMO-RECEIPT-054');
  await account.getByText('Report payment', { exact: true }).click();
  await account.getByText('Verify receipt', { exact: true }).click();
  await account.getByText('SUCCESSFUL', { exact: true }).waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot('account-payments');
  await account.getByRole('button', { name: 'Delivery', exact: true }).click();
  await account.getByText('Confirm delivery', { exact: true }).click();
  await account.getByText('1 used', { exact: true }).waitFor();
  await account.getByRole('button', { name: 'Ledger', exact: true }).click();
  await account.getByText('Delivery confirmed', { exact: true }).waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot('account-vendor');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('account-mobile');
  await page.setViewportSize({ width: 1360, height: 860 });

  // 5. Menus: Set Lunch daily menu with Veg, Non-Veg & Custom Jain items
  await nav('Menus');
  await page.getByText('Daily menus', { exact: true }).waitFor();
  const lunchCard = page
    .locator('section.sub-card')
    .filter({ has: page.getByRole('heading', { name: 'Lunch', exact: true }) })
    .first();
  await lunchCard
    .getByRole('button', { name: /Set daily menu|Edit daily menu/ })
    .click();
  await page.locator('[name="menuTitle"]').fill('Homestyle Special Thali');
  await page.getByLabel('Dish 1 name').fill('Paneer Makhani & 4 Phulka');
  await page.getByLabel('Dish 1 preference').selectOption('VEG');
  await click('Add dish');
  await page.getByLabel('Dish 2 name').fill('Homestyle Chicken Curry & Rice');
  await page.getByLabel('Dish 2 preference').selectOption('NON_VEG');
  await click('Add dish');
  await page.getByLabel('Dish 3 name').fill('Jain Dal Fry & Steamed Rice');
  await page.getByLabel('Dish 3 preference').selectOption('CUSTOM');
  await page.getByLabel('Dish 3 custom label').fill('Jain');
  await click('Save menu');
  await page.getByText('Homestyle Special Thali', { exact: true }).waitFor();
  await page.getByText('Paneer Makhani & 4 Phulka', { exact: true }).waitFor();
  await fit();
  await shot('phase6-menus');

  // 6. Customer Portal (/customer): Meera views subscription & menu and submits Extra Meal request
  await paceBrowser();
  await signOut(page, click);
  await signIn(page, fill, submit, customerEmail, password + '2');
  await page.waitForURL('**/customer**');
  await page.getByText('Monthly Veg Lunch (30)', { exact: true }).waitFor();
  await page.getByText('Homestyle Special Thali', { exact: true }).waitFor();
  await account.getByText('1 used', { exact: true }).waitFor();
  await shot('account-customer');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('account-customer-mobile');
  await page.setViewportSize({ width: 1360, height: 860 });

  await page
    .getByRole('button', { name: 'Extra meal', exact: true })
    .first()
    .click();
  await page.locator('[name="custExtraDate"]').fill(extraDate);
  await page.locator('[name="custExtraQty"]').fill('2');
  await page
    .locator('[name="custExtraNote"]')
    .fill('Parents visiting for lunch');
  await click('Submit request');
  await page.getByText('1 → 3 meals', { exact: true }).first().waitFor();
  await fit();
  await shot('phase6-customer-portal');

  // 7. Vendor reviews & approves extra meal, adds kitchen holiday, checks dashboard counts
  await paceBrowser();
  await signOut(page, click);
  await signIn(page, fill, submit, 'browser.vendor@example.org', password);
  await page.waitForURL('**/vendor**');

  await nav('Meal requests');
  await page
    .getByText(/Parents visiting for lunch/)
    .first()
    .waitFor();
  await fit();
  await shot('phase6-requests-holidays');

  await page
    .getByRole('button', { name: 'Approve', exact: true })
    .first()
    .click();
  await page.getByText('Extra meal requests (0)', { exact: true }).waitFor();
  await page
    .getByRole('button', { name: 'Kitchen holidays', exact: true })
    .click();
  await page.locator('[name="holidayName"]').fill('Kitchen Maintenance Day');
  await page.locator('[name="holidayDate"]').fill(holidayDate);
  await click('Schedule holiday');
  await page.getByText('Kitchen Maintenance Day', { exact: true }).waitFor();

  await nav('Overview');
  await page.getByText('Meal preparation', { exact: true }).waitFor();
  await page.getByText('Today’s deliveries', { exact: true }).waitFor();
  await fit();
  await shot('phase6-dashboard');

  await nav('Deliveries');
  await page.getByRole('heading', { name: 'Daily deliveries' }).waitFor();
  await page
    .locator('.ops .op-row')
    .getByText('DELIVERED', { exact: true })
    .first()
    .waitFor();
  await shot('phase7-deliveries');
  await page.getByLabel('Service date').fill(addDays(today, 1));
  await page
    .locator('.ops .op-row')
    .getByText('SCHEDULED', { exact: true })
    .first()
    .waitFor();
  await page.context().setOffline(true);
  await page
    .getByRole('button', { name: 'Cancel', exact: true })
    .first()
    .click();
  await page
    .getByLabel('Notes or correction reason')
    .fill('Kitchen closed early');
  await page.getByRole('button', { name: 'Confirm cancelled' }).click();
  await page.getByText(/1 batch/).waitFor();
  await page.context().setOffline(false);
  await page
    .locator('.ops .op-row')
    .getByText('CANCELLED', { exact: true })
    .first()
    .waitFor();
  await page
    .getByText('Retry sync', { exact: true })
    .waitFor({ state: 'hidden' });
  console.log('PASS Phase 7 offline dispatch and automatic replay');

  await page.getByRole('button', { name: 'Routes', exact: true }).click();
  await page.getByLabel('Route name').fill('Central Surat');
  await page.getByRole('checkbox', { name: /Meera Patel/ }).check();
  await page.getByRole('button', { name: /Save route/ }).click();
  await page
    .getByText(/Central Surat/)
    .first()
    .waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('phase7-mobile');
  await page.setViewportSize({ width: 1360, height: 860 });
  await nav('Billing');
  const choice = page.getByLabel('Customer account');
  await choice
    .locator('option')
    .filter({ hasText: 'Meera Patel' })
    .waitFor({ state: 'attached' });
  await choice.selectOption({
    index: await choice
      .locator('option')
      .evaluateAll((ops) =>
        ops.findIndex((x) => x.textContent.includes('Meera Patel')),
      ),
  });
  await click('New invoice');
  await click('Issue invoice');
  await page.getByText(/^INV-/).first().waitFor();
  await shot('phase8-invoices');
  const [pdf] = await Promise.all([
    page.waitForEvent('download'),
    click('Download invoice'),
  ]);
  assert.ok(pdf.suggestedFilename().endsWith('.pdf'));
  assert.equal(await pdf.failure(), null);
  await click('Record payment');
  await page.getByLabel('Amount', { exact: true }).fill('100');
  await click('Save payment');
  await page
    .getByText(/CASH ·/)
    .first()
    .waitFor();
  await click('Ledger');
  await page.getByText(/Closing balance/).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('phase8-ledger-mobile');
  await page.setViewportSize({ width: 1360, height: 860 });
  console.log('PASS Phase 8 issue invoice, PDF, receipt and mobile ledger');
  // 8. Mobile responsive check (390x844) on Subscriptions screen
  await nav('Subscriptions');
  await page.getByText('Meera Patel').first().waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await fit();
  await shot('phase6-mobile');
  await page.setViewportSize({ width: 1360, height: 860 });

  await paceBrowser();
  await signOut(page, click);
  await signIn(page, fill, submit, customerEmail, password + '2');
  await page.waitForURL('**/customer**');
  await page.getByText('Recent deliveries', { exact: true }).waitFor();
  await page
    .getByText('Monthly Veg Lunch (30)', { exact: true })
    .first()
    .waitFor();
  await shot('phase9-dashboard');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('phase9-home-mobile');
  await page.setViewportSize({ width: 1360, height: 860 });
  const tab = (name) =>
    page
      .getByRole('navigation', { name: 'Customer navigation' })
      .getByRole('button', { name, exact: true })
      .click();
  await tab('Billing');
  await page.getByText(/^INV-/).first().waitFor();
  await click('Receipts');
  await page
    .getByText(/CASH ·/)
    .first()
    .waitFor();
  const [receipt] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download receipt' }).first().click(),
  ]);
  assert.equal(await receipt.failure(), null);
  await shot('phase9-finance');
  const [statement] = await Promise.all([
    page.waitForEvent('download'),
    click('Download statement'),
  ]);
  assert.equal(await statement.failure(), null);
  await page.setViewportSize({ width: 390, height: 844 });
  await tab('Meals');
  await page.getByText(/meals? delivered this month/).waitFor();
  await shot('phase9-calendar-mobile');
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Meal', exact: true })
    .selectOption('Lunch');
  await page
    .getByRole('combobox', { name: 'Day', exact: true })
    .selectOption(today);
  await fit();
  await page.getByRole('button', { name: 'Report issue' }).first().click();
  await page
    .getByLabel('Description', { exact: true })
    .fill('Please check the delivery time.');
  await click('Submit complaint');
  await page
    .getByText(/Lunch · Delivery issue/)
    .first()
    .waitFor();
  await shot('phase9-support-mobile');
  await tab('Profile');
  await page.getByLabel('Food preference').selectOption('CUSTOM');
  await page.getByLabel('Preference details').fill('Jain');
  await click('Save personal details');
  await page.getByText(/Profile saved/).waitFor();
  await shot('phase9-profile-mobile');
  await page.setViewportSize({ width: 1360, height: 860 });
  await paceBrowser();
  await signOut(page, click);
  await signIn(page, fill, submit, 'browser.vendor@example.org', password);
  await page.waitForURL('**/vendor**');
  await nav('Support');
  await page
    .locator('summary')
    .filter({ hasText: 'Delivery issue' })
    .first()
    .click();
  await page
    .getByLabel('Response', { exact: true })
    .fill('Confirmed with your driver.');
  await page.getByLabel('Decision').selectOption('RESOLVED');
  await click('Send response');
  await page.getByText('RESOLVED', { exact: true }).first().waitFor();
  await shot('phase9-vendor-support');
  console.log(
    'PASS Phase 9 dashboard, receipt, calendar, report, profile, vendor response',
  );
  console.log(
    'PASS Phase 6 browser workflow: plans, subscriptions, lifecycle, menus, customer portal & dashboard',
  );
}
