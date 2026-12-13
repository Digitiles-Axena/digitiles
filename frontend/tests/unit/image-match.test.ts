import { describe, expect, it } from 'vitest';
import {
  colourDiff,
  compareLooks,
  describePixels,
  nameColour,
  namePattern,
  rankLooks,
  rgbToLab,
  swatchFromWords,
  type Look,
} from '@/domain/image-match';

const N = 128;

/** An RGBA image filled by `px(x, y)`. */
function image(px: (x: number, y: number) => [number, number, number]) {
  const d = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const [r, g, b] = px(x, y);
      d.set([r, g, b, 255], (y * N + x) * 4);
    }
  return describePixels(d, N, N)!;
}

/** Deterministic noise in [-a, a]. */
const noise = (x: number, y: number, a: number) => ((((x * 73856093) ^ (y * 19349663)) % 1000) / 500) * a - a;

const plainWhite = image((x, y) => {
  const n = noise(x, y, 2);
  return [240 + n, 240 + n, 236 + n];
});
const plainBrown = image(() => [140, 105, 79]);
const woodGrain = image((x, y) => {
  const v = 125 + 30 * Math.sin(y / 2.2 + Math.sin(x / 40) * 2);
  return [v + 15, v * 0.78, v * 0.55];
});
const checker = image((x, y) =>
  (Math.floor(x / 16) + Math.floor(y / 16)) % 2 ? [40, 70, 140] : [245, 245, 245],
);

describe('colour', () => {
  it('converts sRGB to Lab', () => {
    const [L, a, b] = rgbToLab(255, 255, 255);
    expect(L).toBeCloseTo(100, 0);
    expect(Math.abs(a)).toBeLessThan(0.5);
    expect(Math.abs(b)).toBeLessThan(0.5);
    expect(rgbToLab(0, 0, 0)[0]).toBeCloseTo(0, 0);
  });

  it('counts lightness less than hue in colour difference', () => {
    const base = rgbToLab(200, 200, 200);
    const darker = rgbToLab(170, 170, 170);
    const bluer = rgbToLab(185, 195, 225);
    expect(colourDiff(base, darker)).toBeLessThan(colourDiff(base, bluer));
  });

  it('names colours in plain words', () => {
    expect(nameColour(rgbToLab(245, 245, 243)).colour).toBe('white');
    expect(nameColour(rgbToLab(160, 163, 167))).toEqual({ colour: 'grey', tone: null });
    expect(nameColour(rgbToLab(30, 31, 33)).colour).toBe('black');
    expect(nameColour(rgbToLab(140, 105, 79)).colour).toBe('brown');
    expect(nameColour(rgbToLab(217, 199, 167)).colour).toBe('beige');
    expect(nameColour(rgbToLab(23, 46, 15))).toEqual({ colour: 'green', tone: 'dark' });
    expect(nameColour(rgbToLab(91, 127, 166)).colour).toBe('blue');
  });
});

describe('describePixels', () => {
  it('finds one main colour and no texture on a plain tile', () => {
    expect(plainWhite.colours).toHaveLength(1);
    expect(nameColour(plainWhite.colours[0]!.lab).colour).toBe('white');
    expect(namePattern(plainWhite)).toBe('calm');
  });

  it('sees grain running one way', () => {
    expect(woodGrain.grain).toBeGreaterThan(0.45);
    expect(namePattern(woodGrain)).toBe('lined');
  });

  it('sees a two-colour pattern as busy, with both colours', () => {
    expect(namePattern(checker)).toBe('busy');
    expect(checker.colours).toHaveLength(2);
    expect(checker.colours[0]!.weight).toBeCloseTo(0.5, 1);
  });

  it('ignores transparent pixels and refuses images with too few usable ones', () => {
    const d = new Uint8ClampedArray(N * N * 4);
    expect(describePixels(d, N, N)).toBeNull();
  });

  it('is deterministic', () => {
    expect(image((x, y) => (x > 64 ? [200, 80, 60] : [240, 240, 240]))).toEqual(
      image((x, y) => (x > 64 ? [200, 80, 60] : [240, 240, 240])),
    );
  });
});

describe('ranking', () => {
  const cand = (id: string, look: Look, source: 'texture' | 'drawing' | 'description' = 'drawing') => ({
    item: { id },
    look,
    source,
  });

  it('ranks the same look first and marks it similar', () => {
    const [first] = rankLooks(plainWhite, [
      cand('brown', plainBrown),
      cand('white', plainWhite),
      cand('wood', woodGrain),
    ]);
    expect(first!.item.id).toBe('white');
    expect(first!.similarColour).toBe(true);
    expect(first!.similarPattern).toBe(true);
  });

  it('puts texture ahead of colour when colours are close', () => {
    const brownPlain = image(() => [150, 112, 80]);
    const ranked = rankLooks(woodGrain, [cand('plain', brownPlain), cand('grain', woodGrain)]);
    expect(ranked.map((r) => r.item.id)).toEqual(['grain', 'plain']);
  });

  it('trusts a colour name less than a drawing or texture', () => {
    const ranked = rankLooks(plainWhite, [
      cand('words', plainWhite, 'description'),
      cand('drawn', plainWhite),
    ]);
    expect(ranked[0]!.item.id).toBe('drawn');
    expect(ranked[1]!.score).toBeLessThan(ranked[0]!.score);
  });

  it('scores stay between 0 and 1 and fall with distance', () => {
    const near = compareLooks(plainWhite, plainWhite);
    const far = compareLooks(plainWhite, plainBrown);
    expect(near.score).toBeLessThanOrEqual(1);
    expect(far.score).toBeGreaterThanOrEqual(0);
    expect(far.score).toBeLessThan(near.score);
  });

  it('limits the number of results', () => {
    const many = Array.from({ length: 20 }, (_, i) => cand(String(i), plainWhite));
    expect(rankLooks(plainWhite, many, 5)).toHaveLength(5);
  });
});

describe('swatchFromWords', () => {
  it('maps colour and pattern words (English and Bengali) to a swatch', () => {
    expect(swatchFromWords('Grey', 'marble')).toMatchObject({ pattern: 'marble' });
    expect(swatchFromWords('সাদা', null)).toMatchObject({ pattern: 'plain' });
    expect(swatchFromWords('Walnut', 'plank')?.pattern).toBe('wood');
  });

  it('makes light and dark variants', () => {
    const grey = swatchFromWords('grey', null)!;
    const light = swatchFromWords('light grey', null)!;
    const dark = swatchFromWords('dark grey', null)!;
    const L = (hex: string) =>
      rgbToLab(...(hex.match(/\w\w/g)!.map((h) => parseInt(h, 16)) as [number, number, number]))[0];
    expect(L(light.base)).toBeGreaterThan(L(grey.base));
    expect(L(dark.base)).toBeLessThan(L(grey.base));
  });

  it('returns null without a known colour word', () => {
    expect(swatchFromWords(null, 'marble')).toBeNull();
    expect(swatchFromWords('multi', null)).toBeNull();
  });
});
