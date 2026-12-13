import { expect, test } from '@playwright/test';
import { lbl, main, signIn } from './helpers';

test.describe('photo mode', () => {
  test('photo → floor corners → required length → tiles with quantities', async ({ page }) => {
    await page.goto('/en/visualizer?mode=photo');
    await expect(main(page).getByRole('tab', { name: 'Your room photo' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    // A plain test picture made in the browser (no fixture file): light walls over a darker floor.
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
      for (let i = 0; i < 400; i++) {
        g.fillStyle = i % 2 ? '#222' : '#fff';
        g.fillRect((i * 37) % 800, (i * 53) % 600, 3, 3);
      }
      const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.9));
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    });
    await page.getByTestId('photo-file').setInputFiles({
      name: 'room.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from(jpeg),
    });

    await expect(page.getByTestId('photo-stage')).toBeVisible();
    await expect(main(page).getByRole('button', { name: 'Floor corner 1 (far left)' })).toBeVisible();
    // Corners move with the keyboard too.
    await main(page).getByRole('button', { name: 'Floor corner 1 (far left)' }).press('Shift+ArrowLeft');
    await main(page).getByRole('button', { name: 'Next', exact: true }).click();

    // The scale step cannot be skipped: tiles need one real length.
    const use = main(page).getByRole('button', { name: 'Use this length' });
    await expect(use).toBeDisabled();
    await page.getByLabel(lbl('Length (ft)')).fill('12');
    await use.click();

    await expect(page.getByTestId('photo-tiles')).toBeVisible();
    await expect(main(page).getByText(/sq ft → about \d+ boxes/)).toBeVisible();
    await expect(main(page).getByRole('button', { name: 'Download image' })).toBeEnabled();
  });

  test('detection failures fall back to the server, then to placing corners by hand', async ({ page }) => {
    // No model download in tests: the detector cannot be fetched, as on a phone without a connection.
    await page.context().route(/huggingface\.co|hf\.co|cdn\.jsdelivr\.net/, (r) => r.abort());
    await signIn(page, 'customer@digitiles.test', '/en/visualizer?mode=photo');
    await page.goto('/en/visualizer?mode=photo');
    const png = await page.evaluate(async () => {
      const c = document.createElement('canvas');
      c.width = 640;
      c.height = 480;
      const g = c.getContext('2d')!;
      g.fillStyle = '#d8d4cc';
      g.fillRect(0, 0, 640, 480);
      g.fillStyle = '#8a7a66';
      g.fillRect(0, 280, 640, 200);
      const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'));
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    });
    await page.getByTestId('photo-file').setInputFiles({
      name: 'room.png',
      mimeType: 'image/png',
      buffer: Buffer.from(png),
    });

    await expect(main(page).getByText(/about 91 MB is downloaded/)).toBeVisible();
    await main(page).getByRole('button', { name: 'Find floor and walls' }).click();
    await expect(main(page).getByText(/detector could not be downloaded/)).toBeVisible({ timeout: 60_000 });

    // The demo has no server detection: the page says so and keeps the manual corners.
    await main(page).getByRole('button', { name: 'Try on our server' }).click();
    await expect(main(page).getByText('Server detection is not available right now.')).toBeVisible();
    await expect(main(page).getByText('You can always place the corners by hand.')).toBeVisible();
    await expect(main(page).getByRole('button', { name: 'Next', exact: true })).toBeEnabled();
  });

  test('refuses files that are not photos', async ({ page }) => {
    await page.goto('/en/visualizer?mode=photo');
    await page.getByTestId('photo-file').setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('hello'),
    });
    await expect(main(page).getByText('Only JPEG, PNG or WebP photos can be used.')).toBeVisible();
  });
});
