import { describe, expect, it } from 'vitest';
import {
  cleanMask,
  combine,
  decodeRle,
  encodeRle,
  maskArea,
  pickMask,
  resizeMask,
  stabilityScore,
  topProfile,
  type BinaryMask,
  type MaskCandidate,
} from '@/domain/masks';

/** A w × h mask set where `fn(x, y)` is true. */
const mask = (w: number, h: number, fn: (x: number, y: number) => boolean): BinaryMask => {
  const data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data[y * w + x] = fn(x, y) ? 1 : 0;
  return { width: w, height: h, data };
};

describe('masks', () => {
  it('round-trips run-length encoding and refuses bad runs', () => {
    const m = mask(40, 30, (x, y) => (x - 20) ** 2 + (y - 15) ** 2 < 80);
    const rle = encodeRle(m);
    expect(decodeRle(rle, 40, 30)!.data).toEqual(m.data);
    expect(decodeRle([...rle, 5], 40, 30)).toBeNull();
    expect(decodeRle([-1, 1201], 40, 30)).toBeNull();
    // Starts with a run of 0s even when the first pixel is set.
    expect(encodeRle(mask(2, 1, () => true))).toEqual([0, 2]);
  });

  it('removes specks and fills pinholes but keeps furniture-sized holes', () => {
    const m = mask(100, 100, (x, y) => {
      if (y < 50) return x > 95 && y < 2; // a 4 × 2 speck up top
      if (x === 50 && y === 75) return false; // a pinhole
      return !(x >= 20 && x < 40 && y >= 60 && y < 80); // a 20 × 20 hole (a table)
    });
    const c = cleanMask(m, 0.002);
    expect(c.data[0 * 100 + 97]).toBe(0);
    expect(c.data[75 * 100 + 50]).toBe(1);
    expect(c.data[70 * 100 + 30]).toBe(0);
  });

  it('prefers the steadiest plausible candidate, not the highest model score', () => {
    const floor = mask(50, 40, (_, y) => y > 25);
    const all = mask(50, 40, () => true);
    const low = mask(50, 40, (_, y) => y > 25 && y < 28);
    const cands: MaskCandidate[] = [
      { mask: all, score: 1.0, stability: 0.4 },
      { mask: floor, score: 0.97, stability: 0.95 },
      { mask: low, score: 0.99, stability: 0.99 },
    ];
    const pts: [number, number, 1][] = [
      [0.3, 0.9, 1],
      [0.7, 0.9, 1],
    ];
    // `all` is too big, `low` misses the points; the floor wins.
    expect(pickMask(cands, pts, 'floor')!.mask).toBe(floor);
    // A "not this" point inside the floor rules it out.
    expect(pickMask(cands, [...pts, [0.5, 0.8, 0]], 'floor')).toBeNull();
  });

  it('computes stability from logits', () => {
    expect(stabilityScore([3, 3, 0.5, -3])).toBeCloseTo(2 / 3);
    expect(stabilityScore([-3, -3])).toBe(0);
  });

  it('reads the floor top edge column by column', () => {
    const m = mask(100, 80, (x, y) => y >= 40 + Math.floor(x / 10));
    const p = topProfile(m, 10);
    expect(p[0]!.y).toBeCloseTo(40 / 80, 5);
    expect(p[9]!.y).toBeCloseTo(49 / 80, 5);
    // Furniture standing on the floor (a hole) and a gap along the bottom row don't move the edge.
    const table = mask(100, 80, (x, y) => y >= 40 && y < 79 && !(x >= 20 && x < 60 && y >= 55 && y < 75));
    expect(topProfile(table, 10).map((q) => q.y * 80)).toEqual(Array(10).fill(40));
    // A column without floor has no edge.
    expect(
      Number.isNaN(
        topProfile(
          mask(10, 10, (x) => x >= 5),
          2,
        )[0]!.y,
      ),
    ).toBe(true);
  });

  it('resizes and combines', () => {
    const m = mask(4, 4, (x) => x < 2);
    const r = resizeMask(m, 8, 2);
    expect(maskArea(r)).toBe(8);
    const c = combine(
      m,
      mask(4, 4, (_, y) => y === 0),
      0,
    );
    expect(maskArea(c)).toBe(6);
  });
});
