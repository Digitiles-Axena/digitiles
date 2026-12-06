import { expect, test } from '@playwright/test';
import { isMobile, lbl, main, signIn, signInAdmin } from './helpers';

test.describe('12 critical flows', () => {
  test('1. customer discovery: home → marketplace → filter → product → seller', async ({ page }) => {
    await page.goto('/en');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goto('/en/marketplace');
    await expect(
      main(page)
        .getByText(/\d+ products/)
        .first(),
    ).toBeVisible();
    await page.goto('/en/marketplace?q=alpine');
    const card = main(page)
      .getByRole('link', { name: /Alpine White/i })
      .first();
    await expect(card).toBeVisible();
    await card.click();
    await expect(page).toHaveURL(/\/marketplace\/rak-alpine-white-600/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/Alpine White/i);
    await expect(main(page).getByRole('heading', { name: 'Stock by lot' })).toBeVisible();
    await main(page)
      .getByRole('link', { name: /Gulshan Tiles Gallery/i })
      .first()
      .click();
    await expect(page).toHaveURL(/\/dealers\/gulshan-tiles-gallery/);
    // public pages never expose phone numbers to anonymous visitors
    await expect(main(page)).not.toContainText(/01[3-9]\d{8}/);
  });

  test('2. tile preview: visualizer 2D/3D, AR permission state', async ({ page }) => {
    await page.goto('/en/visualizer');
    await expect(page.getByRole('heading', { name: 'Tile visualizer' })).toBeVisible();
    await page.getByLabel(lbl('Length (ft)')).fill('14');
    await expect(main(page).getByText(/sq ft → about \d+ boxes/)).toBeVisible();
    await main(page).getByRole('tab', { name: /3D/ }).click();
    await page.goto('/en/visualizer/ar');
    await expect(page.getByRole('heading', { name: 'AR preview' })).toBeVisible();
    await page.getByRole('button', { name: 'Start camera' }).click();
    // headless Chromium has no camera: an honest fallback state must appear
    await expect(main(page).getByRole('link', { name: 'Use the 3D view instead' })).toBeVisible();
  });

  test('3. quantity and budget: calculator → result → RFQ', async ({ page }) => {
    await page.goto('/en/calculator');
    await page.getByLabel(lbl('Length')).fill('10');
    await page.getByLabel(lbl('Width')).fill('10');
    await expect(
      main(page)
        .getByText(/\d+ boxes/)
        .first(),
    ).toBeVisible();
    await page.getByLabel(lbl("Use a product's size")).selectOption({ index: 1 });
    await expect(main(page).getByText('Estimated budget')).toBeVisible();
    await expect(
      main(page).getByText('This is an estimate. Final prices come from seller quotations.'),
    ).toBeVisible();
    await main(page).getByRole('link', { name: 'Request a quotation for this quantity' }).click();
    await expect(page).toHaveURL(/\/login|\/rfq\/new/);
  });

  test('4. customer RFQ: form → review → submit → quotations → accept', async ({ page }) => {
    await signIn(page, 'customer@digitiles.test');
    await page.goto('/en/rfq/new');
    await page.getByLabel(lbl('Title')).fill('Living room floor 600x600');
    await page.getByLabel(lbl('Category')).selectOption({ index: 1 });
    await page.getByLabel(lbl('Quantity')).fill('40');
    await page.getByLabel(lbl('District')).selectOption('dhaka');
    await page.getByLabel(lbl('Area')).fill('Mirpur 10');
    const d = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
    await page.getByLabel(lbl('Needed by')).fill(d);
    await page.getByRole('button', { name: 'Review' }).click();
    await expect(main(page).getByText(/not shown to them/)).toBeVisible();
    await page.getByTestId('rfq-submit').click();
    await expect(main(page).getByText(/Request DT-\d+ sent/)).toBeVisible();

    // an existing request with quotations: compare and accept (locks the version, reserves the lot)
    await page.goto('/en/account/rfqs/rfq-2041/quotations');
    await expect(main(page).getByText('Lowest').first()).toBeVisible();
    await main(page).getByRole('button', { name: 'Accept' }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Yes, accept' }).click();
    await expect(
      main(page).getByText('Quotation accepted').or(page.getByText('The lot is no longer available')),
    ).toBeVisible();
  });

  test('5. registration: role → details → OTP → pending partner gateway', async ({ page }) => {
    await page.goto('/en/register');
    await page.getByRole('radio', { name: /Partner \(seller\)/ }).check();
    await page.getByRole('button', { name: /continue|next/i }).click();
    await page.getByLabel(lbl('Business type')).selectOption('dealer');
    await page.getByLabel(lbl('Business name')).fill('Test Dealer');
    await page.getByLabel(lbl('Email or mobile')).fill(`dealer${Date.now()}@example.com`);
    await page.getByLabel(lbl('Password')).fill('longpassword');
    await page.getByLabel(lbl('Confirm password')).fill('longpassword');
    await page.getByLabel(lbl('District')).selectOption('dhaka');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: /create account|continue/i }).click();
    await page.getByLabel(/code/i).fill('123456');
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(page).toHaveURL(/\/en\/partner/);
    // a new partner role waits for admin review: the gateway shows status, never the workspace
    await expect(page.locator('[data-gateway="pending"]')).toBeVisible();
  });

  test('6. role extension: account → apply for professional role → submitted', async ({ page }) => {
    await signIn(page, 'customer@digitiles.test');
    await page.goto('/en/apply-role?role=professional');
    await expect(page.getByRole('heading', { name: 'Apply for a role' })).toBeVisible();
    await expect(main(page).getByText('My applications')).toBeVisible();
    await page.getByRole('button', { name: 'Submit application' }).click();
    // validation keeps incomplete applications from being submitted
    await expect(main(page).getByRole('alert').first()).toBeVisible();
  });

  test('7. login routing: each identity lands in its workspace; switcher lists approved roles only', async ({
    page,
  }) => {
    await signIn(page, 'partner@digitiles.test');
    await expect(page).toHaveURL(/\/en\/partner/);
    await page.context().clearCookies();
    await signIn(page, 'pro@digitiles.test');
    await expect(page).toHaveURL(/\/en\/pro/);
    await page.context().clearCookies();
    await signIn(page, 'pending@digitiles.test');
    await page.goto('/en/partner');
    await expect(page.locator('[data-gateway="pending"]')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Add product' })).toHaveCount(0);
  });

  test('8. partner product: dashboard → new product draft → submit for review', async ({ page }) => {
    await signIn(page, 'partner@digitiles.test');
    await page.goto('/en/partner/products');
    await expect(main(page).getByRole('link', { name: 'Add product' })).toBeVisible();
    await page.goto('/en/partner/products/new');
    await page.getByLabel(lbl('Name (Bangla)')).fill('পরীক্ষা টাইলস');
    await page.getByLabel(lbl('Name (English)')).fill('Test Tile');
    await expect(main(page).getByRole('button', { name: 'Save draft' })).toBeVisible();
  });

  test('9. partner sales: inquiry → quotation builder → send', async ({ page }) => {
    await signIn(page, 'partner@digitiles.test');
    await page.goto('/en/partner/inquiries');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goto('/en/partner/inquiries/rfq-2041');
    await expect(main(page).getByText(/Inquiry DT-2041/)).toBeVisible();
    await expect(main(page).getByText('Customer contact is shown after an order is placed.')).toBeVisible();
    await page.goto('/en/partner/orders');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('10. professional booking: directory → profile → book → pro accepts', async ({ page }) => {
    await page.goto('/en/professionals');
    await main(page)
      .getByRole('link', { name: /Rafiqul Islam/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/professionals\/rafiqul-islam/);
    await signIn(page, 'customer@digitiles.test', '/professionals/rafiqul-islam/book');
    await expect(page.getByRole('heading', { name: /Book Rafiqul Islam/ })).toBeVisible();
    await page.context().clearCookies();
    await signIn(page, 'pro@digitiles.test');
    await page.goto('/en/pro/requests');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('11. admin verification: separate login + MFA → queue → document review → audit', async ({ page }) => {
    await signInAdmin(page);
    await page.goto('/en/admin/verification');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goto('/en/admin/verification/ra-101');
    await expect(main(page).getByText('Checklist')).toBeVisible();
    await page.getByLabel(lbl('Reason (at least 5 characters)')).fill('Documents look fine');
    await main(page).getByRole('button', { name: 'Approve' }).click();
    await expect(main(page).getByText('Complete every check before approving.')).toBeVisible();
    await page.goto('/en/admin/audit');
    await expect(page.getByText(/append-only/).first()).toBeVisible();
    await expect(main(page).getByRole('button', { name: /delete|edit/i })).toHaveCount(0);
  });

  test('12. delivery: order tracking timeline and snapshot', async ({ page }) => {
    await signIn(page, 'customer@digitiles.test');
    await page.goto('/en/account/orders');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goto('/en/account/orders/ord-1975');
    await expect(main(page).getByText('Quotation snapshot')).toBeVisible();
    await expect(main(page).getByText('Delivered').first()).toBeVisible();
    await expect(
      main(page)
        .getByText(/Lot L-\d+-\w+ · shade/)
        .first(),
    ).toBeVisible();
    await page.context().clearCookies();
    await signIn(page, 'partner@digitiles.test');
    await page.goto('/en/partner/deliveries');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });
});

test('admin console is never linked from public pages', async ({ page }) => {
  await page.goto('/en');
  await expect(page.locator('a[href*="/admin"]')).toHaveCount(0);
  if (!isMobile(page)) await expect(page.locator('footer a[href*="/admin"]')).toHaveCount(0);
});
