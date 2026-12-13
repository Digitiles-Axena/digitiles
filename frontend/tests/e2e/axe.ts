import { createRequire } from 'node:module';
import { expect, type Page } from '@playwright/test';

// axe-core is injected directly: @axe-core/playwright ships its own newer playwright-core, which clashes with the
// project's @playwright/test when both are loaded.
const AXE = createRequire(__filename).resolve('axe-core/axe.min.js');

type AxeResult = { violations: { id: string; nodes: { target: string[] }[] }[] };

/** Runs axe on the page's main content and fails with the list of violations. */
export async function expectNoViolations(page: Page, label: string) {
  // Cards fade in: a half-transparent card would be measured with lower contrast than it ends up with.
  await page
    .waitForFunction(
      () =>
        [...document.querySelectorAll<HTMLElement>('main [style*="opacity"]')].every(
          (el) => el.style.opacity === '' || el.style.opacity === '1',
        ),
      undefined,
      { timeout: 5000 },
    )
    .catch(() => undefined);
  await page.addScriptTag({ path: AXE });
  const r = await page.evaluate(
    () =>
      (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<unknown> } }).axe.run(
        { include: [['main']] },
        { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } },
      ) as Promise<AxeResult>,
  );
  const found = r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(found, `${label}\n${found.join('\n')}`).toEqual([]);
}
