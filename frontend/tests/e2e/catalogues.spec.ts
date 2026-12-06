import { expect, test, type Page } from '@playwright/test';
import probity from '../../vendors/probity/vendor.json';
import { isMobile, main } from './helpers';

const first = probity.catalogues[0];
const viewerUrl = `/en/catalogues/probity/${first.id}`;

async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** One-finger horizontal swipe on an element (real TouchEvents, as on a phone). */
async function swipe(page: Page, testId: string, dx: number) {
  await page.getByTestId(testId).evaluate((el, dx) => {
    const r = el.getBoundingClientRect();
    const y = r.top + r.height / 2;
    const x0 = r.left + r.width / 2 - dx / 2;
    const touch = (x: number) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
    el.dispatchEvent(
      new TouchEvent('touchstart', { bubbles: true, touches: [touch(x0)], changedTouches: [touch(x0)] }),
    );
    el.dispatchEvent(
      new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [touch(x0 + dx)] }),
    );
  }, dx);
}

const counter = (page: Page) => page.getByTestId('viewer-counter');

test.describe('Catalogues', () => {
  test('nav item opens the dealer list with Probity', async ({ page }) => {
    await page.goto('/en');
    if (isMobile(page)) {
      await page.getByRole('button', { name: 'Open menu' }).click();
      await page.getByRole('dialog').getByRole('link', { name: 'Catalogues' }).click();
    } else {
      await page
        .getByRole('navigation', { name: 'Main navigation' })
        .getByRole('link', { name: 'Catalogues' })
        .click();
    }
    await expect(page).toHaveURL(/\/en\/catalogues$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Catalogues' })).toBeVisible();
    if (!isMobile(page))
      await expect(
        page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Catalogues' }),
      ).toHaveAttribute('aria-current', 'page');
    const card = main(page).getByRole('link', { name: /Probity/ });
    await expect(card).toContainText('Manufacturer');
    await expect(card).toContainText(`${probity.catalogues.length} catalogues`);
    await noHorizontalScroll(page);
    await card.click();
    await expect(page).toHaveURL(/\/en\/catalogues\/probity$/);
  });

  test('dealer page: cards in vendor.json order, title search, valid Download', async ({ page }) => {
    await page.goto('/en/catalogues/probity');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Probity');
    const cards = page.getByTestId('catalogue-card');
    await expect(cards).toHaveCount(probity.catalogues.length);
    const titles = await cards.getByRole('heading').allTextContents();
    expect(titles).toEqual(probity.catalogues.map((c) => c.title));
    // Placeholder about text is never shown.
    await expect(main(page)).not.toContainText('TODO');
    const dl = cards.first().getByRole('link', { name: /^Download/ });
    await expect(dl).toHaveAttribute('href', /^https:\/\//);
    await expect(dl).toHaveAttribute('href', first.downloadUrl);
    await expect(dl).toHaveAttribute('target', '_blank');
    await expect(dl).toHaveAttribute('rel', 'noopener noreferrer');
    await noHorizontalScroll(page);

    await page.getByTestId('catalogue-search').fill('glossy');
    const expected = probity.catalogues.filter((c) => /glossy/i.test(c.title)).map((c) => c.title);
    await expect(cards).toHaveCount(expected.length);
    expect(await cards.getByRole('heading').allTextContents()).toEqual(expected);
    await page.getByTestId('catalogue-search').fill('no such catalogue');
    await expect(cards).toHaveCount(0);
    await expect(main(page)).toContainText('No catalogue matches that title');
  });

  test('View opens the viewer on page 1; next/prev and keys turn pages', async ({ page }) => {
    await page.goto('/en/catalogues/probity');
    await page.getByTestId('catalogue-card').first().getByRole('link', { name: /^View/ }).click();
    await expect(page).toHaveURL(new RegExp(`/catalogues/probity/${first.id}`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(first.title);
    await expect(counter(page)).toHaveText(`1 / ${first.pages}`);
    const img = page.getByTestId('viewer-page');
    await expect(img).toHaveAttribute('alt', `${first.title}, page 1 of ${first.pages}`);
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
    await page.getByRole('button', { name: 'Next page' }).last().click();
    await expect(counter(page)).toHaveText(`2 / ${first.pages}`);
    await expect(page).toHaveURL(/[?&]page=2$/);
    await page.getByRole('button', { name: 'Previous page' }).last().click();
    await expect(counter(page)).toHaveText(`1 / ${first.pages}`);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await expect(counter(page)).toHaveText(`3 / ${first.pages}`);
    await page.keyboard.press('ArrowLeft');
    await expect(counter(page)).toHaveText(`2 / ${first.pages}`);
    await expect(page).toHaveURL(/[?&]page=2$/);
    await expect(page.getByRole('link', { name: /^Download/ })).toHaveAttribute('href', first.downloadUrl);
    await noHorizontalScroll(page);
  });

  test('?page=N deep link opens that page and out-of-range values are clamped', async ({ page }) => {
    await page.goto(`${viewerUrl}?page=5`);
    await expect(counter(page)).toHaveText(`5 / ${first.pages}`);
    await expect(page.getByTestId('viewer-page')).toHaveAttribute(
      'src',
      new RegExp(`/${first.id}/p-005\\.jpg$`),
    );
    await page.goto(`${viewerUrl}?page=9999`);
    await expect(counter(page)).toHaveText(`${first.pages} / ${first.pages}`);
    await expect(page).toHaveURL(new RegExp(`[?&]page=${first.pages}$`));
  });

  test('thumbnail grid jumps to a page', async ({ page }) => {
    await page.goto(viewerUrl);
    await page.getByRole('button', { name: 'Show all page thumbnails' }).click();
    const grid = page.getByTestId('thumb-grid');
    await expect(grid.getByRole('button')).toHaveCount(first.pages);
    await grid.getByRole('button', { name: 'Go to page 7', exact: true }).click();
    await expect(grid).toBeHidden();
    await expect(counter(page)).toHaveText(`7 / ${first.pages}`);
    await expect(page).toHaveURL(/[?&]page=7$/);
  });

  test('swipe turns pages on touch devices', async ({ page }) => {
    test.skip(!isMobile(page), 'touch only');
    await page.goto(viewerUrl);
    await expect(counter(page)).toHaveText(`1 / ${first.pages}`);
    await swipe(page, 'viewer-stage', -160);
    await expect(counter(page)).toHaveText(`2 / ${first.pages}`);
    await swipe(page, 'viewer-stage', 160);
    await expect(counter(page)).toHaveText(`1 / ${first.pages}`);
    await noHorizontalScroll(page);
  });

  test('Probity is a verified manufacturer partner with a "View catalogues" button', async ({ page }) => {
    await page.goto('/en/manufacturers');
    const card = main(page).getByRole('link', { name: /Probity/ });
    await expect(card).toBeVisible();
    await expect(card).toContainText('Verified');
    await card.click();
    await expect(page).toHaveURL(/\/en\/dealers\/probity$/);
    await expect(main(page)).toContainText('Manufacturer');
    // No personal data and no products on the public profile.
    await expect(main(page)).not.toContainText(/@|\+880|01[3-9]\d{8}/);
    await expect(main(page).getByRole('heading', { name: 'Products' })).toHaveCount(0);
    await noHorizontalScroll(page);
    await main(page).getByRole('link', { name: 'View catalogues' }).click();
    await expect(page).toHaveURL(/\/en\/catalogues\/probity$/);
  });
});
