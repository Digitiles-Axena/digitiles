import { describe, expect, it } from 'vitest';
import {
  AR_LIMITS,
  addMark,
  closeMarks,
  floorCorrection,
  floorPointAt,
  frameFor,
  fromFloor,
  isHorizontal,
  outlineAreaM2,
  patchAround,
  patternLattice,
  projectToImage,
  reduceOffset,
  snapshotSetup,
  toFloor,
  type ArView,
  type V3,
} from '@/domain/ar';
import { FLOOR_FRAME, FLOOR_PLANE, surfaceUv, unproject } from '@/domain/pose';
import { solveSetup } from '@/domain/photo-scene';
import { TILE_PATTERNS, tileAt, type TileLayout } from '@/domain/tiling';
import type { Pt } from '@/domain/homography';

/** A WebXR-style view: column-major perspective projection and camera pose looking at a target. */
function view(eye: V3, target: V3, width = 1440, height = 1080, fovYDeg = 55): ArView {
  const f = 1 / Math.tan((fovYDeg * Math.PI) / 360);
  const aspect = width / height;
  const n = 0.1;
  const far = 100;
  const projection = [
    f / aspect,
    0,
    0,
    0,
    0,
    f,
    0,
    0,
    0,
    0,
    (far + n) / (n - far),
    -1,
    0,
    0,
    (2 * far * n) / (n - far),
    0,
  ];
  const norm = (v: V3): V3 => {
    const l = Math.hypot(...v);
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const cross = (a: V3, b: V3): V3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const z = norm([eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]);
  const x = norm(cross([0, 1, 0], z));
  const y = cross(z, x);
  const transform = [...x, 0, ...y, 0, ...z, 0, ...eye, 1];
  return { width, height, projection, transform };
}

const near = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(eps);

describe('floor frame', () => {
  it('uses the room convention: u along e1, v = up × e1 (u = X, v = −Z)', () => {
    const f = frameFor([[1, 0, 2]], [1, 0, 0])!;
    expect(toFloor(f, [2, 0, 2])).toEqual([1000, 0]);
    const [u, v] = toFloor(f, [1, 0, 1]);
    near(u, 0);
    near(v, 1000);
  });

  it('turns u along the first edge once there are two marks, and round-trips points', () => {
    const f = frameFor(
      [
        [0, 0.02, 0],
        [3, 0.02, 4],
      ],
      [1, 0, 0],
    )!;
    expect(f.e1[0]).toBeCloseTo(0.6);
    expect(f.e1[2]).toBeCloseTo(0.8);
    const p: V3 = [1.3, 0.02, -0.4];
    const back = fromFloor(f, toFloor(f, p));
    back.forEach((c, i) => near(c, p[i]!));
  });
});

describe('marking', () => {
  const pts: V3[] = [
    [0, 0, 0],
    [2, 0.01, 0],
    [2, -0.01, -1.5],
  ];

  it('adds marks at the first mark’s height and closes near the first', () => {
    let r = addMark([], pts[0]!);
    r = addMark(r.points, pts[1]!);
    r = addMark(r.points, pts[2]!);
    expect(r.status).toBe('added');
    expect(r.points.every((p) => p[1] === 0)).toBe(true);
    const closed = addMark(r.points, [0.1, 0, -0.05]);
    expect(closed.status).toBe('closed');
    expect(closed.closed).toBe(true);
    expect(outlineAreaM2(closed.points)).toBeCloseTo(1.5);
  });

  it('refuses double taps, crossing edges and too many marks', () => {
    expect(addMark([pts[0]!], [0.05, 0, 0]).status).toBe('too-close');
    const zig: V3[] = [
      [0, 0, 0],
      [2, 0, 0],
      [2, 0, -2],
      [1, 0, 1],
    ];
    expect(addMark(zig.slice(0, 3), zig[3]!).status).toBe('crossing');
    const many: V3[] = Array.from({ length: AR_LIMITS.maxPoints }, (_, i) => [
      Math.cos(i / 2) * 3,
      0,
      Math.sin(i / 2) * 3,
    ]);
    expect(addMark(many, [9, 0, 9]).status).toBe('full');
  });

  it('closes only real areas', () => {
    expect(closeMarks(pts.slice(0, 2)).status).toBe('too-small');
    const sliver: V3[] = [
      [0, 0, 0],
      [1, 0, 0],
      [2, 0, 0.01],
    ];
    expect(closeMarks(sliver).status).toBe('too-small');
    expect(closeMarks(pts).closed).toBe(true);
  });

  it('offers a 2 m × 2 m patch along the heading', () => {
    const patch = patchAround([1, 0, 1], [0, -0.5, -1]);
    expect(outlineAreaM2(patch)).toBeCloseTo(4);
    const f = frameFor(patch, [1, 0, 0])!;
    // First edge along the heading (−Z): tiles run away from the viewer.
    near(f.e1[0], 0);
    near(f.e1[2], -1);
    expect(closeMarks(patch).closed).toBe(true);
  });
});

describe('tracking checks', () => {
  it('re-anchors only beyond 2 cm per metre', () => {
    expect(floorCorrection(0, 0.015, 0.5)).toBeNull();
    expect(floorCorrection(0, 0.03, 1)).toBeCloseTo(0.03);
    expect(floorCorrection(0, 0.05, 3)).toBeNull();
    expect(floorCorrection(0, -0.07, 3)).toBeCloseTo(-0.07);
  });

  it('accepts horizontal hit poses only', () => {
    const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    expect(isHorizontal(identity)).toBe(true);
    const wall = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1];
    expect(isHorizontal(wall)).toBe(false);
  });
});

describe('camera', () => {
  const v = view([0.3, 1.5, 1], [0, 0, -1.2]);

  it('projects floor points and finds them again from the pixel', () => {
    const p: V3 = [0.4, 0, -0.8];
    const px = projectToImage(v, p)!;
    const back = floorPointAt(v, px, 0)!;
    back.forEach((c, i) => near(c, p[i]!, 1e-9));
    expect(projectToImage(v, [0, 0, 5])).toBeNull();
    // Above the horizon of a camera looking ahead.
    expect(floorPointAt(view([0, 1.5, 0], [0, 1.4, -5]), [720, 0], 0)).toBeNull();
  });
});

describe('snapshot to photo design', () => {
  it('gives photo mode marks that solve to the same floor coordinates', () => {
    for (const [eye, target] of [
      [
        [0, 1.45, 0.6],
        [0.2, 0, -1.4],
      ],
      [
        [-1, 1.2, 0],
        [0.5, 0, -1],
      ],
    ] as [V3, V3][]) {
      const v = view(eye, target);
      const marks = patchAround([0, 0, -1.2], [0.3, 0, -1]);
      const frame = frameFor(marks, [1, 0, 0])!;
      const outline = marks.map((m) => toFloor(frame, m));
      const r = snapshotSetup(v, frame, outline)!;
      expect(r).not.toBeNull();
      expect(r.setup.scale!.mm).toBeGreaterThanOrEqual(200);
      expect(r.setup.outlines.floor!.length).toBeGreaterThanOrEqual(3);
      for (const q of r.setup.quad) {
        expect(q[0]).toBeGreaterThan(0);
        expect(q[0]).toBeLessThan(v.width);
      }
      const pose = solveSetup(r.setup)!;
      expect(pose.fitError).toBeLessThan(0.002);
      for (const p of [
        [0.2, 0, -1],
        [-0.4, 0, -1.6],
        [0.5, 0, -0.7],
      ] as V3[]) {
        const px = projectToImage(v, p)!;
        const w = unproject(pose, px, FLOOR_PLANE)!;
        const photoUv = surfaceUv(FLOOR_FRAME, w);
        const arUv = toFloor(frame, p);
        // Within 2 mm: the lens is rounded to 0.1 mm.
        expect(Math.abs(photoUv[0] - (arUv[0] - r.shift[0]))).toBeLessThan(2);
        expect(Math.abs(photoUv[1] - (arUv[1] - r.shift[1]))).toBeLessThan(2);
      }
    }
  });

  it('gives up when no floor within 5 m is in view', () => {
    const v = view([0, 1.5, 0], [0, 3, -5]);
    const frame = frameFor([[0, 0, -1]], [1, 0, 0])!;
    expect(snapshotSetup(v, frame, [])).toBeNull();
  });

  it('moves tile offsets so every pattern lines up after the origin moves', () => {
    for (const pattern of TILE_PATTERNS) {
      for (const orientation of [0, 90] as const) {
        const layout: TileLayout = {
          widthMm: 300,
          lengthMm: 600,
          groutMm: 3,
          pattern,
          orientation,
          offsetU: 40,
          offsetV: -25,
          faceCount: 1,
          randomRotation: false,
        };
        const shift: Pt = [-1234.5, 987.25];
        const [ou, ov] = reduceOffset(layout, [layout.offsetU - shift[0], layout.offsetV - shift[1]]);
        const moved = { ...layout, offsetU: ou, offsetV: ov };
        const [A, B] = patternLattice(layout);
        expect(Math.abs(ou)).toBeLessThan(Math.hypot(...A) + Math.hypot(...B) + 1);
        for (const [u, v] of [
          [10, 20],
          [333, -812],
          [-1500, 47],
          [2222, 1111],
        ] as Pt[]) {
          const a = tileAt(layout, u, v);
          const b = tileAt(moved, u - shift[0], v - shift[1]);
          expect(Math.abs(a.along - b.along), `${pattern} ${orientation}`).toBeLessThan(1e-6);
          expect(Math.abs(a.across - b.across), `${pattern} ${orientation}`).toBeLessThan(1e-6);
        }
      }
    }
  });
});
