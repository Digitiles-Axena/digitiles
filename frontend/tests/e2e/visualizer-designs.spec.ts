import { expect, test, type Page } from '@playwright/test';
import { lbl, main, signIn } from './helpers';

// Saved designs in the demo live in this browser (mock API in local storage), so each test signs in and works in
// one browser context. The share page is opened in the same context for the same reason.

async function saveRoom(page: Page, title: string, asNew = false) {
  const panel = page.getByTestId('design-save');
  await panel.getByLabel('Design name').fill(title);
  await panel.getByRole('button', { name: asNew ? 'Save as a new design' : 'Save', exact: true }).click();
  await expect(page.getByText(asNew ? 'Design saved' : /Design saved|Changes saved/).first()).toBeVisible();
  await expect(panel.getByText(`Saved as “${title}”.`)).toBeVisible();
}

test.describe('saved designs', () => {
  test('3D room: save, save as new, share, open link, revoke, compare, quotation for every tile', async ({
    page,
  }) => {
    await signIn(page, 'customer@digitiles.test', '/en/visualizer');
    await page.goto('/en/visualizer?room=bathroom');
    await expect(page.getByTestId('viz-canvas')).toBeVisible();

    await saveRoom(page, 'E2E bath A');
    await expect(page).toHaveURL(/[?&]design=/);
    await saveRoom(page, 'E2E bath B', true);

    // Share: a link to the rendered picture and tiles only.
    const share = page.getByTestId('design-share');
    await share.getByRole('button', { name: 'Create a share link' }).click();
    const url = await share.getByTestId('share-url').inputValue();
    expect(url).toMatch(/\/visualizer\/d\/[A-Za-z0-9_-]{22}$/);
    const path = new URL(url).pathname;
    expect(path).toMatch(/^\/en\/visualizer\/d\//);

    await page.goto(path);
    await expect(main(page).getByRole('heading', { name: 'E2E bath B' })).toBeVisible();
    await expect(main(page).getByText('Tiles in this design')).toBeVisible();
    await expect(main(page).getByTestId('shared-try')).toHaveAttribute(
      'href',
      /\/visualizer\?.*room=bathroom/,
    );
    const robots = await page.locator('meta[name="robots"]').getAttribute('content');
    expect(robots).toContain('noindex');

    // Revoke from the designs list, then the link stops working.
    await page.goto('/en/account/designs');
    const cards = main(page).getByTestId('design-card');
    await expect(cards).toHaveCount(2);
    await cards.filter({ hasText: 'E2E bath B' }).getByRole('button', { name: 'Share' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Stop sharing' }).click();
    await expect(page.getByText('Sharing stopped. The old link no longer works.')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.goto(path);
    await expect(main(page).getByText('This link is not available')).toBeVisible();

    // Compare both, then ask for a quotation covering every tile with its boxes.
    await page.goto('/en/account/designs');
    await main(page).getByRole('checkbox', { name: 'Compare “E2E bath A”' }).click();
    await main(page).getByRole('checkbox', { name: 'Compare “E2E bath B”' }).click();
    await main(page).getByTestId('compare-open').click();
    await expect(page).toHaveURL(/\/account\/designs\/compare\?ids=/);
    const compare = main(page).getByTestId('design-compare');
    await expect(compare.getByRole('region')).toHaveCount(2);
    await expect(compare.getByRole('region', { name: 'E2E bath A' }).getByRole('row')).not.toHaveCount(1);

    await compare.getByRole('region', { name: 'E2E bath A' }).getByTestId('design-rfq').click();
    await expect(page).toHaveURL(/\/rfq\/new\?items=/);
    const items = main(page).getByTestId('rfq-items');
    await expect(items.getByRole('listitem')).not.toHaveCount(0);
    const boxes = await items
      .getByRole('spinbutton')
      .evaluateAll((els) => els.map((e) => Number((e as HTMLInputElement).value)));
    expect(boxes.every((n) => n >= 1)).toBe(true);
    await expect(main(page).getByTestId('rfq-total')).toHaveText(
      new RegExp(`^${boxes.reduce((a, b) => a + b, 0)} box`),
    );
    await expect(page.getByLabel(lbl('Title'))).toHaveValue('E2E bath A');

    // Delete one design.
    await page.goto('/en/account/designs');
    await main(page).getByRole('button', { name: 'Delete “E2E bath A”' }).click();
    await page.getByTestId('design-delete-confirm').click();
    await expect(main(page).getByTestId('design-card')).toHaveCount(1);
  });

  test('photo design: saved with its photo and reopened at the tiles step', async ({ page }) => {
    await signIn(page, 'customer@digitiles.test', '/en/visualizer?mode=photo');
    await page.goto('/en/visualizer?mode=photo');
    const jpeg = await page.evaluate(async () => {
      const c = document.createElement('canvas');
      c.width = 800;
      c.height = 600;
      const g = c.getContext('2d')!;
      g.fillStyle = '#d8d4cc';
      g.fillRect(0, 0, 800, 600);
      g.fillStyle = '#8a7a66';
      g.beginPath();
      g.moveTo(200, 330);
      g.lineTo(600, 330);
      g.lineTo(800, 600);
      g.lineTo(0, 600);
      g.fill();
      const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.9));
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    });
    await page.getByTestId('photo-file').setInputFiles({
      name: 'room.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from(jpeg),
    });
    await main(page).getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByLabel(lbl('Length (ft)')).fill('12');
    await main(page).getByRole('button', { name: 'Use this length' }).click();
    await expect(page.getByTestId('photo-tiles')).toBeVisible();

    await saveRoom(page, 'E2E my lounge');
    await page.goto('/en/account/designs');
    const card = main(page).getByTestId('design-card').filter({ hasText: 'E2E my lounge' });
    await expect(card.getByText('Your photo')).toBeVisible();
    await card.getByRole('link', { name: 'Open' }).click();

    await expect(page).toHaveURL(/[?&]design=/);
    await expect(page.getByTestId('photo-tiles')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByTestId('design-save').getByLabel('Design name')).toHaveValue('E2E my lounge');
    await expect(main(page).getByText(/sq ft → about \d+ boxes/)).toBeVisible();
  });

  test('signed-out visitors are asked to log in to save', async ({ page }) => {
    await page.goto('/en/visualizer');
    await expect(main(page).getByRole('link', { name: 'Log in to save' })).toBeVisible();
  });
});
