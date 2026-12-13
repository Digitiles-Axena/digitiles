import { expect, test, type Page } from '@playwright/test';
import { expectNoViolations } from './axe';

// Search by image: the customer's photo is measured in the browser and compared with the catalogue's tiles.

type Kind = 'white-subway' | 'wood';

/** Draws a test photo in the page and returns it as JPEG bytes. */
async function photo(page: Page, kind: Kind) {
  const bytes = await page.evaluate(async (kind) => {
    const c = document.createElement('canvas');
    c.width = 900;
    c.height = 600;
    const g = c.getContext('2d')!;
    if (kind === 'white-subway') {
      // White brick-bond tiles with light grout, like a kitchen wall.
      g.fillStyle = '#F1F1EF';
      g.fillRect(0, 0, 900, 600);
      g.fillStyle = '#CFCFCC';
      for (let row = 0; row < 600 / 50; row++) {
        g.fillRect(0, row * 50, 900, 2);
        for (let x = (row % 2) * 75; x < 900; x += 150) g.fillRect(x, row * 50, 2, 50);
      }
    } else {
      // Brown planks with grain running along them.
      for (let y = 0; y < 600; y++) {
        const v = 120 + 22 * Math.sin(y / 2.5 + Math.sin(y / 37) * 3);
        g.fillStyle = `rgb(${v + 20}, ${v * 0.75}, ${v * 0.5})`;
        g.fillRect(0, y, 900, 1);
      }
    }
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.9));
    return Array.from(new Uint8Array(await blob.arrayBuffer()));
  }, kind);
  return { name: `${kind}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(bytes) };
}

/** Requests with a body bigger than a few KB: the photo must never leave the browser. */
function watchUploads(page: Page) {
  const big: string[] = [];
  page.on('request', (r) => {
    const body = r.postDataBuffer();
    if (body && body.length > 4096) big.push(`${r.method()} ${r.url()} (${body.length} bytes)`);
  });
  return big;
}

test.describe('search by image', () => {
  test('finds white tiles for a white tile photo, on the device', async ({ page }) => {
    const uploads = watchUploads(page);
    await page.goto('/en/image-search');
    await expect(page.getByRole('heading', { name: 'Search by image' })).toBeVisible();
    await expect(page.getByText('Coming soon')).toHaveCount(0);
    await page.getByTestId('image-search-file').setInputFiles(await photo(page, 'white-subway'));

    await expect(page.getByTestId('image-search-query')).toContainText('white');
    await expect(page.getByTestId('image-search-result').first()).toBeVisible({ timeout: 20_000 });
    const top = (await page.getByTestId('image-search-result').allInnerTexts()).slice(0, 3).join(' ');
    expect(top).toMatch(/white/i);
    await expect(page.getByTestId('image-search-results')).toContainText(
      'Matched by colour and pattern only',
    );
    await expect(page.getByTestId('image-search-result').first()).toContainText(/Compared (with|by)/);

    // Filters: wall tiles only still gives results.
    await page.getByRole('button', { name: 'Wall', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Wall', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByTestId('image-search-result').first()).toBeVisible();

    // The square moves with the keyboard.
    const square = page.getByTestId('image-search-frame');
    const before = await square.evaluate((el) => (el as HTMLElement).style.left);
    await square.focus();
    await page.keyboard.press('Shift+ArrowLeft');
    await expect.poll(() => square.evaluate((el) => (el as HTMLElement).style.left)).not.toBe(before);

    await expectNoViolations(page, 'image search with results');
    expect(uploads).toEqual([]);
  });

  test('finds wood-look tiles for a wood grain photo', async ({ page }) => {
    await page.goto('/en/image-search');
    await page.getByTestId('image-search-file').setInputFiles(await photo(page, 'wood'));
    await expect(page.getByTestId('image-search-query')).toContainText('lines or grain');
    await expect(page.getByTestId('image-search-result').first()).toBeVisible({ timeout: 20_000 });
    const top = (await page.getByTestId('image-search-result').allInnerTexts()).slice(0, 3).join(' ');
    expect(top).toMatch(/wood|oak|walnut|plank/i);
  });

  test('refuses files that are not photos', async ({ page }) => {
    await page.goto('/en/image-search');
    await page.getByTestId('image-search-file').setInputFiles({
      name: 'notes.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('hello'),
    });
    await expect(page.getByText('This file type is not accepted.')).toBeVisible();
    await expect(page.getByTestId('image-search-results')).toHaveCount(0);
  });
});
