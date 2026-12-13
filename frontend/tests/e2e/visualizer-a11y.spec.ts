import { expect, test } from '@playwright/test';
import { expectNoViolations } from './axe';
import { main, signIn, signInAdmin } from './helpers';

// Automated accessibility checks (WCAG 2.1 A and AA rules that axe can test) on the visualizer screens. The page's
// main content is checked; the shared header and footer are covered by the site's own checks. The 3D canvas itself
// is described by its region label and a screen-reader summary, which axe sees.

test.describe('visualizer accessibility', () => {
  test('3D room with suggestions, photo mode, live AR fallback', async ({ page }) => {
    await signIn(page, 'customer@digitiles.test', '/en/visualizer');
    await page.goto('/en/visualizer?room=bathroom');
    await expect(page.getByTestId('viz-canvas')).toBeVisible();
    const panel = page.getByTestId('recommend-panel');
    await panel.getByLabel('Show three designs').click();
    await panel.getByTestId('recommend-submit').click();
    await expect(panel.getByTestId('recommend-design')).toHaveCount(3);
    await expectNoViolations(page, '3D room');

    await page.goto('/en/visualizer?mode=photo');
    await expect(
      main(page).getByRole('heading', { name: 'Take or choose a photo of your room' }),
    ).toBeVisible();
    await expectNoViolations(page, 'photo mode');

    await page.goto('/en/visualizer/ar');
    await expect(main(page).getByRole('heading', { name: 'Live AR' })).toBeVisible();
    await expect(main(page).getByRole('link', { name: 'Use a room photo instead' })).toBeVisible();
    await expectNoViolations(page, 'live AR fallback');
  });

  test('product page entry point', async ({ page }) => {
    await page.goto('/en/marketplace/rak-alpine-white-600');
    const entry = main(page).getByTestId('view-in-room');
    await expect(entry).toBeVisible();
    await expect(entry.getByRole('link', { name: 'View in your room' })).toHaveAttribute(
      'href',
      /\/en\/visualizer\?product=pr-alpine&mode=photo$/,
    );
    await expect(entry.getByRole('link', { name: 'In a 3D room' })).toHaveAttribute(
      'href',
      /\/en\/visualizer\?product=pr-alpine$/,
    );
    // Desktop Chrome has no WebXR AR: live AR is not offered.
    await expect(entry.getByTestId('view-in-room-ar')).toHaveCount(0);
    await expectNoViolations(page, 'product page');
  });

  test('admin and partner visualizer statistics', async ({ page }) => {
    await signInAdmin(page);
    await page.goto('/en/admin/visualizer-stats');
    const stats = page.getByTestId('viz-stats');
    await expect(stats.getByText('Visualizer sessions')).toBeVisible();
    await expect(stats.getByRole('heading', { name: 'By product' })).toBeVisible();
    await expectNoViolations(page, 'admin statistics');
  });

  test('partner statistics', async ({ page }) => {
    await signIn(page, 'partner@digitiles.test');
    await page.goto('/en/partner/analytics/visualizer');
    const stats = page.getByTestId('viz-stats');
    await expect(stats.getByText(/Counts for your \d+ listed products\./)).toBeVisible();
    await expect(stats.getByText('Visualizer sessions')).toHaveCount(0);
    await expectNoViolations(page, 'partner statistics');
  });
});
