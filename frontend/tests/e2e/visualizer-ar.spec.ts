import { expect, test, type Page } from '@playwright/test';
import { main, signIn } from './helpers';
import { installFakeXr, setHit, type FakeXrState } from './fake-webxr';

const overlay = (page: Page) => page.getByTestId('ar-overlay');

async function startSession(page: Page) {
  await expect(page.getByTestId('ar-state')).toHaveAttribute('data-state', 'ready');
  await page.getByTestId('ar-start').click();
  await expect(overlay(page)).toBeVisible();
}

/** Marks a 1 m × 1 m square with the "Add point" button (the fake hit moves under the reticle). */
async function markSquare(page: Page) {
  for (const p of [
    [-0.5, 0, -0.8],
    [0.5, 0, -0.8],
    [0.5, 0, -1.8],
    [-0.5, 0, -1.8],
  ] as [number, number, number][]) {
    await setHit(page, p);
    await expect(page.getByTestId('ar-add')).toBeEnabled();
    await page.getByTestId('ar-add').click();
  }
}

test.describe('live AR', () => {
  test('without WebXR AR the page explains and leads to photo mode', async ({ page }) => {
    await page.goto('/en/visualizer/ar?room=kitchen');
    await expect(page.getByRole('heading', { name: 'Live AR' })).toBeVisible();
    await expect(page.getByTestId('ar-state')).toHaveAttribute('data-state', 'unsupported');
    await expect(main(page).getByText('Live AR is not available on this device or browser')).toBeVisible();
    await main(page).getByRole('link', { name: 'Use a room photo instead' }).click();
    await expect(page).toHaveURL(/\/visualizer\?mode=photo&room=kitchen/);
  });

  test('a refused permission says so and offers photo mode', async ({ page }) => {
    await installFakeXr(page, { deny: true });
    await page.goto('/en/visualizer/ar');
    await page.getByTestId('ar-start').click();
    await expect(page.getByTestId('ar-state')).toHaveAttribute('data-state', 'denied');
    await expect(main(page).getByText('Camera or AR permission was refused')).toBeVisible();
    await expect(main(page).getByRole('link', { name: 'Use a room photo instead' })).toBeVisible();
  });

  test('scan, mark the floor, tiles with live controls, then exit', async ({ page }) => {
    await installFakeXr(page);
    await page.goto('/en/visualizer');
    await page.getByTestId('mode-ar').click();
    await expect(page).toHaveURL(/\/visualizer\/ar/);
    await startSession(page);

    // Only hit-test is required; the rest is optional.
    const init = await page.evaluate(
      () => (window as unknown as { __fakeXR: FakeXrState }).__fakeXR.lastInit,
    );
    expect(init?.requiredFeatures).toEqual(['hit-test']);
    expect(init?.optionalFeatures).toEqual(
      expect.arrayContaining([
        'dom-overlay',
        'light-estimation',
        'depth-sensing',
        'camera-access',
        'anchors',
      ]),
    );

    // No floor under the reticle: points cannot be added.
    await setHit(page, null);
    await expect(overlay(page).getByText('Move your phone slowly over the floor')).toBeVisible();
    await expect(page.getByTestId('ar-add')).toBeDisabled();

    await markSquare(page);
    await expect(overlay(page).getByText('4 points')).toBeVisible();
    // A second tap on the same spot is refused with a reason.
    await page.getByTestId('ar-add').click();
    await expect(overlay(page).getByText('That point is too close to the last one.')).toBeVisible();
    await page.getByTestId('ar-done').click();
    await expect(overlay(page)).toHaveAttribute('data-phase', 'tiled');
    await expect(page.getByTestId('ar-area')).toHaveText('Area: 1 m²');
    // No depth sensing on this "device": the customer is told the tiles draw over everything.
    await expect(overlay(page).getByText(/Tiles are drawn over everything/)).toBeVisible();
    // No camera access: no picture button, and a pointer to photo mode for saving.
    await expect(page.getByTestId('ar-snapshot')).toHaveCount(0);
    await expect(overlay(page).getByText(/can't save pictures from AR/)).toBeVisible();

    // Live controls: tile, pattern and quantity for the marked area.
    await page.getByTestId('ar-tiles').click();
    const tile = overlay(page).getByLabel('Tile', { exact: true });
    await expect(tile).not.toHaveValue('');
    await overlay(page).getByLabel('Laying pattern').selectOption({ index: 1 });
    await expect(overlay(page).getByText(/sq ft → about \d+ boxes/)).toBeVisible();

    // Undo reopens the outline; the patch shortcut closes a 2 m × 2 m area at once.
    await overlay(page).getByRole('button', { name: 'Start over' }).click();
    await expect(overlay(page)).toHaveAttribute('data-phase', 'scanning');
    await setHit(page, [0, 0, -1.2]);
    await page.getByTestId('ar-patch').click();
    await expect(page.getByTestId('ar-area')).toHaveText('Area: 4 m²');

    await page.getByTestId('ar-exit').click();
    await expect(page.getByTestId('ar-state')).toHaveAttribute('data-state', 'ended');
    await expect(main(page).getByText('Live AR has ended')).toBeVisible();
  });

  test('snapshot with camera access: saved as a design and reopened in photo mode', async ({ page }) => {
    await installFakeXr(page, { grants: ['local-floor', 'dom-overlay', 'camera-access'] });
    await signIn(page, 'customer@digitiles.test', '/en/visualizer/ar');
    await page.goto('/en/visualizer/ar?room=bathroom');
    await startSession(page);
    await setHit(page, [0, 0, -1.4]);
    await page.getByTestId('ar-patch').click();
    await expect(page.getByTestId('ar-area')).toHaveText('Area: 4 m²');

    await page.getByTestId('ar-snapshot').click();
    const picture = page.getByTestId('ar-picture');
    await expect(
      picture.getByRole('img', { name: 'Camera picture with the tiles on the floor' }),
    ).toBeVisible();
    const panel = picture.getByTestId('design-save');
    await panel.getByLabel('Design name').fill('E2E live AR');
    await panel.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(picture.getByText(/Saved\. Open it in photo mode/)).toBeVisible({ timeout: 20_000 });
    await picture.getByRole('link', { name: 'Open in photo mode' }).click();

    await expect(page).toHaveURL(/\/visualizer\?design=/);
    await expect(page.getByTestId('photo-tiles')).toBeVisible({ timeout: 20_000 });

    await page.goto('/en/account/designs');
    const card = main(page).getByTestId('design-card').filter({ hasText: 'E2E live AR' });
    await expect(card.getByText('Live AR', { exact: true })).toBeVisible();
  });
});
