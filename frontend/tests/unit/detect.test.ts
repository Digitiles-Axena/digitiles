import { describe, expect, it } from 'vitest';
import type { Pt } from '@/domain/homography';
import {
  addPoint,
  detectSurfaces,
  floorAt,
  mixesSurfaces,
  refineSurface,
  type Segmenter,
} from '@/domain/detect';
import { SEED_POINTS, maskArea, type BinaryMask, type MaskCandidate, type PromptPoint } from '@/domain/masks';
import { FLOOR_FRAME, FLOOR_PLANE, outlineOnSurface, projectSurfacePolygon, unproject } from '@/domain/pose';
import { area, clipRect } from '@/domain/polygon';
import { maskedAreaM2 } from '@/domain/photo-scene';
import { meanShade, type ShadeMap } from '@/lib/photo-input';
import { F, H, W, camera, floorMask } from './synthetic-room';

const view = camera([2, 1.5, 4.4], [2, 0.3, 0.6]);
const floor = floorMask(view, 4, 4.5);
const invert = (m: BinaryMask): BinaryMask => ({ ...m, data: m.data.map((v) => 1 - v) });
const full = (m: BinaryMask): BinaryMask => ({ ...m, data: new Uint8Array(m.data.length).fill(1) });
const cand = (mask: BinaryMask, stability: number, score = 1): MaskCandidate => ({ mask, score, stability });
/** A mask (same size as `floor`) set inside a box given in photo fractions. */
const box = (x0: number, y0: number, x1: number, y1: number): BinaryMask => ({
  ...floor,
  data: floor.data.map((_, i) => {
    const x = (i % floor.width) / floor.width;
    const y = Math.floor(i / floor.width) / floor.height;
    return x >= x0 && x < x1 && y >= y0 && y < y1 ? 1 : 0;
  }),
});
const minus = (m: BinaryMask, ...cut: BinaryMask[]): BinaryMask => ({
  ...m,
  data: m.data.map((v, i) => (v && !cut.some((c) => c.data[i]) ? 1 : 0)),
});
const at = (m: BinaryMask, p: PromptPoint) =>
  m.data[Math.floor(p[1] * m.height) * m.width + Math.floor(p[0] * m.width)] === 1;

/** A segmenter that answers each prompt set with fixed candidates and records the prompts. */
function fakeSegmenter(answer: (points: PromptPoint[], i: number) => MaskCandidate[]) {
  const calls: PromptPoint[][][] = [];
  const seg: Segmenter = {
    segment: async (sets) => {
      calls.push(sets);
      return sets.map(answer);
    },
  };
  return { seg, calls };
}

describe('detectSurfaces', () => {
  it('keeps the steadiest sensible masks and suggests corners from the floor', async () => {
    const { seg, calls } = fakeSegmenter((_, i) =>
      i === 0
        ? [cand(full(floor), 0.99), cand(floor, 0.95), cand(invert(floor), 0.97)]
        : [cand(floor, 0.9), cand(invert(floor), 0.85)],
    );
    const d = await detectSurfaces(seg, W, H, F);
    // One request: floor and wall prompts, then each floor seed alone.
    expect(calls).toEqual([[SEED_POINTS.floor, SEED_POINTS.walls, ...SEED_POINTS.floor.map((p) => [p])]]);
    // The whole image is too big, and the inverted mask misses the floor seeds.
    expect(maskArea(d.masks.floor!)).toBe(maskArea(floor));
    // The floor answer for the walls hits the negative point at the bottom.
    expect(maskArea(d.masks.walls!)).toBe(maskArea(invert(floor)));
    expect(d.prompts).toEqual({ floor: SEED_POINTS.floor, walls: SEED_POINTS.walls });
    expect(d.corners).not.toBeNull();
    expect(d.mixed).toBe(false);
    const back = unproject(view, d.corners!.quad[0]!, FLOOR_PLANE)!;
    expect(Math.hypot(back[0], back[2])).toBeLessThan(0.05);
  });

  it('flags a floor that takes in furniture, and places no corners on it', async () => {
    // The default prompt returns everything low in the photo; seeds alone fall on a bed, a rug and the floor.
    const all = box(0, 0.6, 1, 1);
    const bed = box(0, 0.6, 0.45, 1);
    const rug = box(0.55, 0.85, 1, 1);
    const open = minus(all, bed, rug);
    const surfaceAt = (p: PromptPoint) => [bed, rug, open].find((m) => at(m, p))!;
    const { seg } = fakeSegmenter((points, i) =>
      i === 0 ? [cand(all, 0.95)] : i === 1 ? [] : [cand(surfaceAt(points[0]!), 0.95)],
    );
    const d = await detectSurfaces(seg, W, H, F);
    expect(maskArea(d.masks.floor!)).toBe(maskArea(all));
    expect(d.mixed).toBe(true);
    expect(d.corners).toBeNull();
  });

  it('returns no masks or corners when nothing fits', async () => {
    const { seg } = fakeSegmenter(() => [cand(full(floor), 0.99)]);
    const d = await detectSurfaces(seg, W, H, F);
    expect(d.masks).toEqual({});
    expect(d.corners).toBeNull();
  });
});

describe('mixesSurfaces', () => {
  it('counts pieces of one surface once, and separate surfaces apart', () => {
    const all = box(0, 0.5, 1, 1);
    // A piece inside another piece of the same floor is not a second surface.
    expect(mixesSurfaces(all, [box(0, 0.5, 1, 1), box(0.2, 0.7, 0.8, 1)])).toBe(false);
    expect(mixesSurfaces(all, [box(0, 0.5, 0.5, 1), box(0.5, 0.5, 1, 1)])).toBe(true);
    // Parts mostly outside the mask, or specks, do not count.
    expect(mixesSurfaces(box(0, 0.5, 0.5, 1), [box(0, 0.5, 0.5, 1), box(0.5, 0.5, 1, 1)])).toBe(false);
    expect(mixesSurfaces(all, [box(0, 0.5, 1, 1), box(0.9, 0.9, 0.95, 0.95)])).toBe(false);
  });
});

describe('floorAt', () => {
  it('takes the surface under the tap alone and places corners on it', async () => {
    const { seg, calls } = fakeSegmenter(() => [cand(invert(floor), 0.99), cand(floor, 0.9)]);
    const pick = await floorAt(seg, [0.5, 0.9], W, H, F);
    expect(calls).toEqual([[[[0.5, 0.9, 1]]]]);
    expect(maskArea(pick!.mask)).toBe(maskArea(floor));
    expect(pick!.prompts).toEqual([[0.5, 0.9, 1]]);
    expect(pick!.corners?.basis).toBe('walls');
  });

  it('finds nothing where no floor-like surface is under the tap', async () => {
    const { seg } = fakeSegmenter(() => [cand(floor, 0.9)]);
    expect(await floorAt(seg, [0.5, 0.05], W, H, F)).toBeNull();
  });
});

describe('refineSurface', () => {
  it('drops masks that cover a removed point', async () => {
    const removed: PromptPoint = [0.5, 0.95, 0];
    const points = addPoint(SEED_POINTS.floor, removed, SEED_POINTS.floor.length);
    const { seg, calls } = fakeSegmenter(() => [cand(floor, 0.95)]);
    expect(await refineSurface(seg, 'floor', points)).toBeNull();
    expect(calls[0]).toEqual([points]);
  });

  it('returns the cleaned mask that respects the points', async () => {
    const { seg } = fakeSegmenter(() => [cand(floor, 0.95)]);
    const m = await refineSurface(seg, 'floor', SEED_POINTS.floor);
    expect(m && maskArea(m)).toBe(maskArea(floor));
  });
});

describe('addPoint', () => {
  it('keeps the seeds and the newest taps', () => {
    const seeds = SEED_POINTS.walls;
    let pts = seeds;
    for (let i = 0; i < 20; i++) pts = addPoint(pts, [i / 20, 0.5, 1], seeds.length, 8);
    expect(pts).toHaveLength(8);
    expect(pts.slice(0, seeds.length)).toEqual(seeds);
    expect(pts[pts.length - 1]).toEqual([19 / 20, 0.5, 1]);
  });

  it('lets a tap overrule nearby points of the other kind, seeds included', () => {
    const pts = addPoint(SEED_POINTS.floor, [0.22, 0.9, 0], SEED_POINTS.floor.length);
    expect(pts).not.toContainEqual([0.2, 0.92, 1]);
    expect(pts).toHaveLength(SEED_POINTS.floor.length);
    expect(pts[pts.length - 1]).toEqual([0.22, 0.9, 0]);
    // Points of the same kind stay.
    expect(addPoint(SEED_POINTS.floor, [0.22, 0.9, 1], SEED_POINTS.floor.length)).toHaveLength(6);
  });
});

describe('maskedAreaM2', () => {
  const floorUv: Pt[] = [
    [0, 0],
    [4000, 0],
    [4000, -4500],
    [0, -4500],
  ];
  const outline = clipRect(projectSurfacePolygon(view, FLOOR_FRAME, floorUv), W, H);
  const visible = area(outlineOnSurface(view, FLOOR_FRAME, outline)!) / 1e6;

  it('matches the outline area when the mask covers it', () => {
    const m = maskedAreaM2(view, FLOOR_FRAME, outline, floor, false, null);
    expect(Math.abs(m - visible) / visible).toBeLessThan(0.03);
  });

  it('counts only the masked part', () => {
    const left: BinaryMask = {
      ...floor,
      data: floor.data.map((v, i) => (i % floor.width < floor.width / 2 ? v : 0)),
    };
    const half = area(outlineOnSurface(view, FLOOR_FRAME, clipRect(outline, W / 2, H))!) / 1e6;
    const m = maskedAreaM2(view, FLOOR_FRAME, outline, left, false, null);
    expect(Math.abs(m - half) / half).toBeLessThan(0.04);
  });
});

describe('meanShade with a mask', () => {
  // Left half dark (0.2), right half bright (0.8).
  const shade: ShadeMap = {
    width: 64,
    height: 32,
    data: Float32Array.from({ length: 64 * 32 }, (_, i) => (i % 64 < 32 ? 0.2 : 0.8)),
  };
  const outline: Pt[] = [
    [0, 0],
    [W, 0],
    [W, H],
    [0, H],
  ];
  it('averages only the masked cells', () => {
    const right: BinaryMask = {
      width: 16,
      height: 8,
      data: Uint8Array.from({ length: 128 }, (_, i) => (i % 16 >= 8 ? 1 : 0)),
    };
    expect(meanShade(shade, outline, W, H)).toBeCloseTo(0.5, 2);
    expect(meanShade(shade, outline, W, H, right)).toBeCloseTo(0.8, 2);
  });
});
