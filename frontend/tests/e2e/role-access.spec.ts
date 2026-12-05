import { expect, test } from '@playwright/test';

/**
 * Signs in as every mock identity (via the mock session cookie) and visits every protected workspace.
 * Allowed → the workspace renders. Not allowed → login redirect, access-denied or the gateway status page.
 * The real backend must enforce the same rules; this only proves the UI never shows a workspace it should not.
 */
const IDENTITIES = {
  anonymous: null,
  customer: 'u-customer',
  partner: 'u-partner',
  partnerPending: 'u-partner-pending',
  professional: 'u-pro',
  multiRole: 'u-multi',
  suspendedAccount: 'u-suspended',
  admin: 'u-admin',
} as const;
const AREAS = {
  customer: ['/account', '/account/orders', '/rfq/new'],
  partner: ['/partner', '/partner/products', '/partner/inquiries'],
  professional: ['/pro', '/pro/requests'],
  admin: ['/admin', '/admin/users', '/admin/audit'],
};
const ALLOWED: Record<keyof typeof IDENTITIES, (keyof typeof AREAS)[]> = {
  anonymous: [],
  customer: ['customer'],
  partner: ['partner'],
  partnerPending: [],
  professional: ['professional'],
  multiRole: ['customer', 'professional'], // its partner role is still pending
  suspendedAccount: [],
  admin: ['admin'],
};

for (const [who, userId] of Object.entries(IDENTITIES) as [keyof typeof IDENTITIES, string | null][]) {
  test(`role access: ${who}`, async ({ page, context, baseURL }) => {
    if (userId)
      await context.addCookies([
        {
          name: 'dt_mock_session',
          value: encodeURIComponent(`${userId}|${Date.now() + 36e5}|0|`),
          url: baseURL!,
        },
      ]);
    for (const [ws, paths] of Object.entries(AREAS) as [keyof typeof AREAS, string[]][]) {
      for (const path of paths) {
        await page.goto(`/en${path}`);
        const blocked = page.locator('[data-gateway]');
        if (ALLOWED[who].includes(ws)) {
          await expect(page.locator('main h1').first(), `${who} should open ${path}`).toBeVisible();
          await expect(blocked).toHaveCount(0);
          await expect(page).toHaveURL(new RegExp(`/en${path}$`));
        } else {
          await expect(
            blocked.or(page.getByLabel(/^Email/)).first(),
            `${who} must not open ${path}`,
          ).toBeVisible();
        }
      }
    }
  });
}
