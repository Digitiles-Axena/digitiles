import { describe, expect, it } from 'vitest';
import type { Pt } from '@/domain/homography';
import type { BinaryMask } from '@/domain/masks';
import { quadFromLines } from '@/domain/auto-corners';
import { FLOOR_PLANE, project, unproject, type Pose, type Vec3 } from '@/domain/pose';
import { applyRoomLayout, newSetup } from '@/domain/photo-scene';
import { fitRoomLayout, shrinkDepth, type DepthMap } from '@/domain/room-layout';
import { F, H, W, camera } from './synthetic-room';

/** Box room x ∈ [0, L], y ∈ [0, CEIL], z ∈ [0, D]; the back wall is z = 0. */
const L = 4;
const D = 4.5;
const CEIL = 2.6;

type Hit = 'floor' | 'ceiling' | 'back' | 'left' | 'right' | 'sofa' | 'beam';
interface Panel {
  hit: Hit;
  axis: 0 | 1 | 2;
  at: number;
  /** Bounds on the other two axes, in axis order. */
  lo: [number, number];
  hi: [number, number];
}

const ROOM: Panel[] = [
  { hit: 'floor', axis: 1, at: 0, lo: [0, 0], hi: [L, D] },
  { hit: 'ceiling', axis: 1, at: CEIL, lo: [0, 0], hi: [L, D] },
  { hit: 'back', axis: 2, at: 0, lo: [0, 0], hi: [L, CEIL] },
  { hit: 'left', axis: 0, at: 0, lo: [0, 0], hi: [CEIL, D] },
  { hit: 'right', axis: 0, at: L, lo: [0, 0], hi: [CEIL, D] },
];
/** A sofa back hiding the middle of the back wall's foot, and a beam face under the ceiling, both upright. */
const SOFA: Panel = { hit: 'sofa', axis: 2, at: 0.6, lo: [1, 0], hi: [2.6, 0.8] };
const BEAM: Panel = { hit: 'beam', axis: 2, at: 0.35, lo: [0, 2.3], hi: [L, CEIL] };

/** What each pixel sees, and its camera depth: ray-cast at depth-map size. */
function render(pose: Pose, panels: Panel[], w: number, h: number) {
  const R = pose.R;
  const hits: Hit[] = [];
  const z = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dc: Vec3 = [(((x + 0.5) / w) * W - W / 2) / F, (((y + 0.5) / h) * H - H / 2) / F, 1];
      // World direction: Rᵀ·dc (R's rows are the camera axes).
      const dw: Vec3 = [0, 1, 2].map((k) => R[k]! * dc[0] + R[3 + k]! * dc[1] + R[6 + k]! * dc[2]) as Vec3;
      let best = Infinity;
      let what: Hit = 'floor';
      for (const p of panels) {
        if (Math.abs(dw[p.axis]) < 1e-9) continue;
        const t = (p.at - pose.C[p.axis]) / dw[p.axis];
        if (!(t > 0) || t >= best) continue;
        const others = [0, 1, 2].filter((k) => k !== p.axis);
        const ok = others.every((k, j) => {
          const v = pose.C[k]! + dw[k]! * t;
          return v >= p.lo[j]! - 1e-6 && v <= p.hi[j]! + 1e-6;
        });
        if (ok) {
          best = t;
          what = p.hit;
        }
      }
      hits.push(what);
      z[y * w + x] = best;
    }
  return { hits, z };
}

/** Depth as the model gives it: relative inverse depth, with an unknown scale and shift and a little noise. */
function depthOf(pose: Pose, panels: Panel[], w = 256, h = 192): DepthMap {
  const { z } = render(pose, panels, w, h);
  const data = new Float32Array(w * h);
  for (let i = 0; i < data.length; i++) data[i] = 3 * (1 / z[i]!) * (1 + 0.003 * Math.sin(i * 12.9898)) + 0.7;
  return { width: w, height: h, data };
}

function maskOf(pose: Pose, panels: Panel[], kinds: Hit[], w = 512, h = 384): BinaryMask {
  const { hits } = render(pose, panels, w, h);
  return { width: w, height: h, data: Uint8Array.from(hits, (k) => (kinds.includes(k) ? 1 : 0)) };
}

const onFloor = (pose: Pose, p: Pt) => unproject(pose, p, FLOOR_PLANE)!;

describe('fitRoomLayout', () => {
  const pose = camera([2, 1.5, 4.4], [2, 1.0, 0.6]);
  const panels = [...ROOM, SOFA, BEAM];
  const depth = depthOf(pose, panels);
  const floor = maskOf(pose, panels, ['floor']);
  const walls = maskOf(pose, panels, ['back', 'left', 'right', 'beam']);
  const layout = fitRoomLayout(depth, floor, walls, W, H)!;

  it('finds the three walls and the ceiling, and not the beam or the sofa', () => {
    expect(layout).not.toBeNull();
    expect(layout.walls.map((w) => w.side)).toEqual(['left', 'back', 'right']);
    expect(layout.ceiling).not.toBeNull();
    expect(layout.walls.every((w) => w.topFromCeiling)).toBe(true);
  });

  it('puts the wall foot lines where the walls meet the floor, also behind the sofa', () => {
    const side = (s: string) => layout.walls.find((w) => w.side === s)!;
    // Back wall: both ends on z = 0, at the room's corners (within 5 cm).
    const [b0, b1] = side('back').foot.map((p) => onFloor(pose, p));
    expect(Math.abs(b0![2])).toBeLessThan(0.05);
    expect(Math.abs(b1![2])).toBeLessThan(0.05);
    expect(Math.abs(b0![0])).toBeLessThan(0.05);
    expect(Math.abs(b1![0] - L)).toBeLessThan(0.05);
    // The middle of the back wall's foot, hidden by the sofa, is on the line too.
    const mid = project(pose, [L / 2, 0, 0])!;
    const [p, q] = side('back').foot;
    const yAt = p[1] + ((q[1] - p[1]) * (mid[0] - p[0])) / (q[0] - p[0]);
    expect(Math.abs(yAt - mid[1])).toBeLessThan(4);
    // Side walls on x = 0 and x = L.
    for (const pt of side('left').foot) expect(Math.abs(onFloor(pose, pt)[0])).toBeLessThan(0.05);
    for (const pt of side('right').foot) expect(Math.abs(onFloor(pose, pt)[0] - L)).toBeLessThan(0.05);
  });

  it('bounds the back wall at the ceiling or the beam, not above', () => {
    const top = Math.min(...layout.walls.find((w) => w.side === 'back')!.outline.map((p) => p[1]));
    const ceilingLine = project(pose, [L / 2, CEIL, 0])![1];
    const beamBottom = project(pose, [L / 2, BEAM.lo[1], BEAM.at])![1];
    // Within one depth-grid cell (96 across, so 768 / 72 ≈ 11 px tall here).
    const cell = H / Math.round(96 / (W / H));
    expect(top).toBeGreaterThan(ceilingLine - cell);
    expect(top).toBeLessThan(beamBottom + cell);
  });

  it('gives a floor rectangle on the room corners', () => {
    const q = quadFromLines(layout.footLines, W, H, F, () => true)!;
    expect(q.walls).toEqual({ back: true, left: true, right: true });
    const [bl, br] = q.quad.map((p) => onFloor(pose, p));
    expect(Math.hypot(bl![0], bl![2])).toBeLessThan(0.06);
    expect(Math.hypot(br![0] - L, br![2])).toBeLessThan(0.06);
  });

  it('applies the walls to a photo setup: back, right and left foot lines and outlines', () => {
    const q = quadFromLines(layout.footLines, W, H, F, () => true)!;
    const { setup, walls } = applyRoomLayout(newSetup(W, H, 26), layout, q.quad);
    expect(walls.sort()).toEqual(['wall-0', 'wall-1', 'wall-3']);
    expect(setup.quad).toEqual(q.quad);
    const back = layout.walls.find((w) => w.side === 'back')!;
    expect(setup.bases['wall-0']).toEqual({ p1: back.foot[0], p2: back.foot[1] });
    expect(setup.outlines['wall-0']).toEqual(back.outline);
    expect(setup.outlines['wall-1']).toBeDefined();
  });

  it('finds two walls in a corner view', () => {
    const corner = camera([3.2, 1.5, 3.6], [0.8, 0.4, 0.3]);
    const ps = [...ROOM];
    const l = fitRoomLayout(
      depthOf(corner, ps),
      maskOf(corner, ps, ['floor']),
      maskOf(corner, ps, ['back', 'left', 'right']),
      W,
      H,
    )!;
    expect(l).not.toBeNull();
    expect(l.walls.length).toBeGreaterThanOrEqual(2);
    const back = l.walls.find((w) => w.side === 'back');
    expect(back).toBeDefined();
    for (const pt of back!.foot) expect(Math.abs(onFloor(corner, pt)[2])).toBeLessThan(0.08);
  });

  it('gives no layout for a close-up of the floor', () => {
    const down = camera([2, 1.5, 2.5], [2, 0, 2]);
    expect(fitRoomLayout(depthOf(down, ROOM), maskOf(down, ROOM, ['floor']), undefined, W, H)).toBeNull();
  });

  it('gives no layout when the floor is too small to fit', () => {
    const empty: BinaryMask = { width: 4, height: 3, data: new Uint8Array(12) };
    expect(fitRoomLayout(depth, empty, walls, W, H)).toBeNull();
  });

  it('is the same for the same photo', () => {
    expect(fitRoomLayout(depth, floor, walls, W, H)).toEqual(layout);
  });
});

describe('shrinkDepth', () => {
  it('averages down to the long side and keeps small maps', () => {
    const big: DepthMap = { width: 8, height: 4, data: Float32Array.from({ length: 32 }, (_, i) => i % 8) };
    const s = shrinkDepth(big, 4);
    expect([s.width, s.height]).toEqual([4, 2]);
    expect(Array.from(s.data.slice(0, 4))).toEqual([0.5, 2.5, 4.5, 6.5]);
    expect(shrinkDepth(big, 16)).toBe(big);
  });
});
