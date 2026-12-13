import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Pt } from '@/domain/homography';
import { decodeRle, type BinaryMask } from '@/domain/masks';
import { area } from '@/domain/polygon';
import { FLOOR_PLANE, focalPx, solveFloorPose, unproject, type Pose } from '@/domain/pose';
import { areaCorners, suggestCorners, fitJunctions } from '@/domain/auto-corners';
import { F, H, W, camera, floorMask } from './synthetic-room';

const onFloor = (pose: Pose, p: Pt) => unproject(pose, p, FLOOR_PLANE)!;

describe('suggestCorners', () => {
  it('finds the back wall corners when three walls are in view', () => {
    const truth = camera([2, 1.5, 4.4], [2, 0.3, 0.6]);
    const s = suggestCorners(floorMask(truth, 4, 4.5), W, H, F)!;
    expect(s).not.toBeNull();
    expect(s.basis).toBe('walls');
    expect(s.walls).toEqual({ back: true, left: true, right: true });
    const [bl, br, nr, nl] = s.quad.map((p) => onFloor(truth, p));
    // Back corners sit in the room's corners (within 4 cm), near corners on the side walls.
    expect(Math.hypot(bl![0], bl![2])).toBeLessThan(0.04);
    expect(Math.hypot(br![0] - 4, br![2])).toBeLessThan(0.04);
    expect(Math.abs(nl![0])).toBeLessThan(0.04);
    expect(Math.abs(nr![0] - 4)).toBeLessThan(0.04);
    // And they form a rectangle: the near edge is parallel to the back wall.
    expect(Math.abs(nl![2] - nr![2])).toBeLessThan(0.05);
  });

  it('uses two wall lines and an upright phone in a corner view', () => {
    const truth = camera([3.4, 1.4, 3.6], [0.4, 0.5, 0.2]);
    const s = suggestCorners(floorMask(truth, 4, 4.5), W, H, F)!;
    expect(s).not.toBeNull();
    const pts = s.quad.map((p) => onFloor(truth, p));
    const corner = pts.find((w) => Math.hypot(w[0], w[2]) < 0.05);
    expect(corner).toBeDefined();
    // Every corner lies on the back wall line (z = 0), the left wall line (x = 0) or is the far corner of the
    // rectangle; edges meet at right angles.
    const e1: Pt = [pts[1]![0] - pts[0]![0], pts[1]![2] - pts[0]![2]];
    const e2: Pt = [pts[2]![0] - pts[1]![0], pts[2]![2] - pts[1]![2]];
    const cos = (e1[0] * e2[0] + e1[1] * e2[1]) / (Math.hypot(...e1) * Math.hypot(...e2));
    expect(Math.abs(cos)).toBeLessThan(0.03);
  });

  it('tolerates furniture hiding part of a wall line', () => {
    const truth = camera([2, 1.5, 4.4], [2, 0.3, 0.6]);
    const clean = suggestCorners(floorMask(truth, 4, 4.5), W, H, F)!;
    const [bl] = clean.quad;
    // A sofa against the back wall, hiding a stretch of the junction right of the left corner.
    const sofa: [number, number, number, number] = [bl![0] + 60, bl![1] - 40, bl![0] + 220, bl![1] + 70];
    const s = suggestCorners(floorMask(truth, 4, 4.5, [sofa]), W, H, F)!;
    expect(s).not.toBeNull();
    const b = onFloor(truth, s.quad[0]!);
    expect(Math.hypot(b[0], b[2])).toBeLessThan(0.08);
  });

  it('ignores furniture at the bottom of the photo and a missing bottom row', () => {
    // As SAM masks come back: a table in the foreground, and the last pixel rows not marked as floor.
    const truth = camera([2, 1.5, 4.4], [2, 0.3, 0.6]);
    const s = suggestCorners(
      floorMask(truth, 4, 4.5, [
        [300, 560, 700, 768],
        [0, 764, W, 768],
      ]),
      W,
      H,
      F,
    )!;
    expect(s).not.toBeNull();
    const b = onFloor(truth, s.quad[0]!);
    expect(Math.hypot(b[0], b[2])).toBeLessThan(0.05);
  });

  it('joins a wall line that furniture against the wall splits into two', () => {
    // From a real SAM 2 mask of a corner view (1024 × 561): a TV unit against the right-hand wall bends that wall's
    // floor line, so the edge fits three runs although only two walls are in view.
    const w = 1024;
    const h = 561;
    const edge = (x: number) =>
      x < 70 ? Infinity : x < 545 ? -0.34 * x + 461.7 : x < 812 ? 0.293 * x + 121.9 : 0.254 * x + 141.3;
    const data = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data[y * w + x] = y >= edge(x) ? 1 : 0;
    const s = suggestCorners({ width: w, height: h, data }, w, h, focalPx(w, h, 26));
    expect(s).not.toBeNull();
    // The room's corner, where the two wall lines meet.
    const near = s!.quad.find((p) => Math.hypot(p[0] - 526, p[1] - 283) < 6);
    expect(near).toBeDefined();
  });

  it('makes no suggestion for a square-on view of one wall', () => {
    // Close to the back wall and looking straight at it: the floor's top edge is a single line.
    const truth = camera([2, 1.5, 3], [2, 0.6, 0]);
    expect(suggestCorners(floorMask(truth, 9, 4.5), W, H, F)).toBeNull();
  });
});

describe('areaCorners', () => {
  const onMask = (m: BinaryMask, [x, y]: Pt) =>
    m.data[Math.floor((y / H) * m.height) * m.width + Math.floor((x / W) * m.width)] === 1;

  it('places a level rectangle on open floor when no wall lines show', () => {
    // Square-on view of one wall, with a sofa and a bed hiding most of the wall line.
    const truth = camera([2, 1.5, 3], [2, 0.6, 0]);
    const mask = floorMask(truth, 9, 4.5, [
      [250, 300, 800, 470],
      [0, 380, 260, 620],
    ]);
    expect(suggestCorners(mask, W, H, F)).toBeNull();
    const s = areaCorners(mask, W, H, F)!;
    expect(s).not.toBeNull();
    expect(s.basis).toBe('area');
    expect(s.walls).toEqual({ back: false, left: false, right: false });
    // Every corner on the floor, clear of the furniture; far and near edges level in the photo.
    for (const p of s.quad) expect(onMask(mask, p)).toBe(true);
    expect(s.quad[0]![1]).toBeCloseTo(s.quad[1]![1], 6);
    expect(s.quad[2]![1]).toBeCloseTo(s.quad[3]![1], 6);
    // It covers a fair share of the open floor, and the camera solve accepts it.
    expect(area(s.quad)).toBeGreaterThan(W * H * 0.08);
    expect(solveFloorPose(s.quad, { f: F, width: W, height: H })).not.toBeNull();
    // A level rectangle seen square-on: its far edge is level on the real floor too.
    const [bl, br] = s.quad.map((p) => onFloor(truth, p));
    expect(Math.abs(bl![2] - br![2])).toBeLessThan(0.01);
  });

  it('makes no suggestion when only slivers of floor are open', () => {
    const truth = camera([2, 1.5, 4.4], [2, 0.3, 0.6]);
    const mask = floorMask(truth, 4, 4.5, [[60, 0, W, H]]);
    expect(areaCorners(mask, W, H, F)).toBeNull();
  });
});

describe('on a real room photo', () => {
  // The model's floor mask from a real photo: a tiled floor with a bed on the left, a sofa at the back, a TV unit on
  // the right and a rug in front, so no wall line is in view. Tile joints were measured by hand on the photo; the
  // lens they imply (from the two vanishing points) is about 17.5 mm.
  const fx = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/room-tiled-floor.json'), 'utf8')) as {
    photo: { width: number; height: number };
    floor: { width: number; height: number; rle: number[] };
  };
  const { width: PW, height: PH } = fx.photo;
  const mask = decodeRle(fx.floor.rle, fx.floor.width, fx.floor.height)!;
  const f = focalPx(PW, PH, 17.5);
  const depthJoints: [Pt, Pt][] = [
    [
      [935, 1412.5],
      [822.5, 1817.5],
    ],
    [
      [1074, 1495],
      [1066, 1845],
    ],
  ];
  const acrossJoints: [Pt, Pt][] = [
    [
      [750, 1480],
      [1200, 1560],
    ],
    [
      [830, 1610],
      [1200, 1695],
    ],
    [
      [750, 1757],
      [1065, 1840],
    ],
  ];
  /** Angle (degrees) between a joint on the floor and the marked rectangle's X (across) or Z (depth) axis. */
  const jointAngle = (quad: Pt[], [p, q]: [Pt, Pt], axis: 'across' | 'depth') => {
    const pose = solveFloorPose(quad, { f, width: PW, height: PH })!;
    const a = unproject(pose, p, FLOOR_PLANE)!;
    const b = unproject(pose, q, FLOOR_PLANE)!;
    const [dx, dz] = [Math.abs(a[0] - b[0]), Math.abs(a[2] - b[2])];
    return (Math.atan2(axis === 'across' ? dz : dx, axis === 'across' ? dx : dz) * 180) / Math.PI;
  };
  /** Distance (photo pixels) from a point to the nearest floor pixel. */
  const offFloor = ([x, y]: Pt) => {
    const sx = PW / mask.width;
    const cx = Math.floor(x / sx);
    const cy = Math.floor(y / sx);
    let best = Infinity;
    for (let j = Math.max(0, cy - 40); j < Math.min(mask.height, cy + 40); j++)
      for (let i = Math.max(0, cx - 40); i < Math.min(mask.width, cx + 40); i++)
        if (mask.data[j * mask.width + i]) best = Math.min(best, Math.hypot(i - cx, j - cy) * sx);
    return best;
  };

  it('lines the rectangle up with the tile joints from the furniture edges', () => {
    const s = suggestCorners(mask, PW, PH, f)!;
    expect(s).not.toBeNull();
    expect(s.basis).toBe('walls');
    // The corners stand on the floor's edge (the fitted lines run along it).
    for (const p of s.quad) expect(offFloor(p)).toBeLessThan(PH * 0.015);
    // Measured: depth joints 3.4° and 7.1° off, across joints 2.7°–5.7°. (The depth is still overestimated: tiles
    // come out 1.4–1.75 times as deep as wide, because the bed and sofa are only roughly square to the room.)
    for (const j of depthJoints) expect(jointAngle(s.quad, j, 'depth')).toBeLessThan(8);
    for (const j of acrossJoints) expect(jointAngle(s.quad, j, 'across')).toBeLessThan(7);
  });

  it('keeps the rough fallback rectangle on open floor', () => {
    const s = areaCorners(mask, PW, PH, f)!;
    expect(s).not.toBeNull();
    for (const p of s.quad) expect(offFloor(p)).toBe(0);
    expect(area(s.quad)).toBeGreaterThan(PW * PH * 0.05);
  });
});

describe('fitJunctions', () => {
  it('splits a bent edge into straight runs and keeps a straight one whole', () => {
    const bent: Pt[] = Array.from({ length: 60 }, (_, i) => {
      const x = i * 10;
      return [x, x < 300 ? 400 - 0.4 * x : 280 + 0.3 * (x - 300)];
    });
    const lines = fitJunctions(bent, 768);
    expect(lines).toHaveLength(2);
    expect(lines[0]!.a).toBeCloseTo(-0.4, 2);
    expect(lines[1]!.a).toBeCloseTo(0.3, 2);
    const straight: Pt[] = Array.from({ length: 60 }, (_, i) => [i * 10, 300 + 0.05 * i * 10]);
    expect(fitJunctions(straight, 768)).toHaveLength(1);
  });
});
