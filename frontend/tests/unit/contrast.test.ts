import fs from 'node:fs';
import { describe, expect, it } from 'vitest';

/** WCAG 2.1 AA contrast for the token pairs the UI actually uses, in light and (derived) dark themes. */
const css = fs.readFileSync('src/styles/tokens.css', 'utf8');
const block = (sel: string) => css.slice(css.indexOf(`${sel} {`), css.indexOf('}', css.indexOf(`${sel} {`)));
const vars = (b: string) =>
  Object.fromEntries(
    [...b.matchAll(/--([\w-]+):\s*(\d+) (\d+) (\d+)/g)].map((m) => [m[1], [+m[2], +m[3], +m[4]]]),
  );
const lum = ([r, g, b]: number[]) => {
  const c = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
export const ratio = (a: number[], b: number[]) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const PAIRS: [string, string, number][] = [
  ['text', 'surface', 4.5],
  ['text', 'card', 4.5],
  ['text-muted', 'card', 4.5],
  ['text-muted', 'surface', 4.5],
  ['primary-fg', 'primary', 4.5],
  ['primary', 'card', 4.5],
  ['primary-on-tint', 'primary-tint', 4.5],
  ['success-fg', 'success-tint', 4.5],
  ['warning-fg', 'warning-tint', 4.5],
  ['danger', 'danger-tint', 4.5],
  ['danger', 'card', 4.5],
  ['text', 'fill-subtle', 4.5],
];

describe.each([[':root'], ['.dark']])('contrast %s', (sel) => {
  const v = { ...vars(block(':root')), ...vars(block(sel)) };
  it.each(PAIRS)('%s on %s ≥ %s:1', (fg, bg, min) => {
    expect(ratio(v[fg], v[bg])).toBeGreaterThanOrEqual(min);
  });
});
