import { expect, test } from '@playwright/test';
import { main, signIn } from './helpers';

// The demo has no AI: suggestions come from the same ranked rules the backend falls back to, labelled as such.

test.describe('tile suggestions', () => {
  test('signed-out visitors are asked to sign in', async ({ page }) => {
    await page.goto('/en/visualizer');
    await expect(main(page).getByRole('link', { name: 'Sign in to get suggestions' })).toBeVisible();
  });

  test('3D room: three designs from the catalogue, labelled, and one applied to the room', async ({
    page,
  }) => {
    await signIn(page, 'customer@digitiles.test', '/en/visualizer');
    await page.goto('/en/visualizer?room=bathroom');
    await expect(page.getByTestId('viz-canvas')).toBeVisible();

    const panel = page.getByTestId('recommend-panel');
    await panel.getByLabel('Style').selectOption('minimalist');
    await panel.getByRole('button', { name: 'White', exact: true }).click();
    await expect(panel.getByRole('button', { name: 'White', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(panel.getByRole('checkbox', { name: 'Walls' })).toBeChecked(); // bathrooms: walls too
    await panel.getByLabel('Anything else? (optional)').fill('easy to clean');
    await panel.getByLabel('Show three designs').click();
    await panel.getByTestId('recommend-submit').click();

    const results = panel.getByTestId('recommend-results');
    await expect(results).toHaveAttribute('data-source', 'rules');
    await expect(results.getByText('Suggested by filters')).toBeVisible();
    const designs = results.getByTestId('recommend-design');
    await expect(designs).toHaveCount(3);
    await expect(designs.first().getByText(/^Estimated cost: /)).toBeVisible();

    const second = designs.nth(1);
    const floorName = (
      await second.locator('[data-testid=recommend-product][data-surface=floor]').innerText()
    ).trim();
    const wallName = (
      await second.locator('[data-testid=recommend-product][data-surface=wall]').innerText()
    ).trim();
    expect(floorName.length).toBeGreaterThan(2);
    await second.getByTestId('recommend-apply').click();
    await expect(page.getByText('Suggestion applied').first()).toBeVisible();

    const summary = page.getByRole('region', { name: 'Room summary' });
    await expect(summary).toContainText(`Floor: ${floorName}`);
    await expect(summary).toContainText(`Back wall: ${wallName}`);
    await expect(summary).toContainText(`Left wall: ${wallName}`);
  });

  test('a budget too small for any tile gives a clear empty answer', async ({ page }) => {
    await signIn(page, 'customer@digitiles.test', '/en/visualizer');
    await page.goto('/en/visualizer?room=living');
    await expect(page.getByTestId('viz-canvas')).toBeVisible();
    const panel = page.getByTestId('recommend-panel');
    await expect(panel.getByRole('checkbox', { name: 'Walls' })).not.toBeChecked();
    await panel.getByLabel('Total budget (৳, optional)').fill('10');
    await panel.getByTestId('recommend-submit').click();
    await expect(panel.getByText('No matching tiles found. Try again with fewer filters.')).toBeVisible();
  });
});
