import { describe, expect, it } from 'vitest';
import type { Pt } from '@/domain/homography';
import { area, clipHalfPlane, isSimplePolygon, pointInPolygon } from '@/domain/polygon';
import {
  FLOOR_FRAME,
  FLOOR_PLANE,
  clipToPlane,
  edgeLength,
  focalPx,
  outlineOnSurface,
  project,
  projectSurfacePolygon,
  scalePose,
  solveFloorPose,
  threeCamera,
  unproject,
  visibleHalfPlane,
  wallFrame,
  type Intrinsics,
  type Pose,
  type Vec3,
} from '@/domain/pose';

const W = 1600;
const H = 1200;
const K: Intrinsics = { f: focalPx(W, H, 26), width: W, height: H };

/** A synthetic camera at `eye` looking at `target` (world Y up), in the module's conventions. */
function camera(eye: Vec3, target: Vec3, k = K): Pose {
  const z = norm(sub(target, eye));
  const x = norm(cross(z, [0, 1, 0]));
  const y = cross(z, x);
  const R = [...x, ...y, ...z];
  const t: Vec3 = [-dot(x, eye), -dot(y, eye), -dot(z, eye)];
  return { K: k, R, t, C: eye, a: 1, b: 1, fitError: 0 };
}
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** Rectangle on the floor: origin, first edge direction (unit, horizontal), sizes. */
function floorRect(o: Vec3, dir: Vec3, a: number, b: number): Vec3[] {
  const side: Vec3 = [-dir[2], 0, dir[0]]; // 90° from dir, towards +Z for dir = +X
  return [
    o,
    [o[0] + dir[0] * a, 0, o[2] + dir[2] * a],
    [o[0] + dir[0] * a + side[0] * b, 0, o[2] + dir[2] * a + side[2] * b],
    [o[0] + side[0] * b, 0, o[2] + side[2] * b],
  ];
}

const close = (a: number, b: number, tol = 1e-6) => expect(Math.abs(a - b)).toBeLessThan(tol);

describe('solveFloorPose', () => {
  it('recovers the camera and the rectangle proportions from four exact corners', () => {
    const truth = camera([1.6, 1.45, 4.2], [1.4, 0.2, 0.8]);
    const rect = floorRect([0.4, 0, 0.6], [1, 0, 0], 2.4, 1.8);
    const quad = rect.map((w) => project(truth, w)!);
    const pose = solveFloorPose(quad, K)!;
    expect(pose).not.toBeNull();
    close(pose.a, 1);
    close(pose.b, 1.8 / 2.4, 1e-6);
    expect(pose.fitError).toBeLessThan(1e-6);
    // Same camera, in rectangle-origin coordinates scaled so the first edge is 1.
    const expected = sub(truth.C, rect[0]!).map((v) => v / 2.4);
    for (let i = 0; i < 3; i++) close(pose.C[i]!, expected[i]!, 1e-6);
    // Scaling to metres restores the true geometry, and the image is unchanged.
    const m = scalePose(pose, 2.4 / edgeLength(pose, 'back'));
    close(m.C[1], 1.45, 1e-6);
    close(edgeLength(m, 'left'), 1.8, 1e-6);
    const p = project(m, [1.2, 0, 0.9])!;
    const q = project(truth, [0.4 + 1.2, 0, 0.6 + 0.9])!;
    close(p[0], q[0], 1e-6);
    close(p[1], q[1], 1e-6);
  });

  it('works for a turned rectangle, portrait photos and corners given anticlockwise', () => {
    const k: Intrinsics = { f: focalPx(1200, 1600, 26), width: 1200, height: 1600 };
    const truth = camera([0.3, 1.6, 3.5], [1.2, 0, 0.5], k);
    const dir = norm([Math.cos(0.4), 0, -Math.sin(0.4)]);
    const rect = floorRect([0.2, 0, 0.9], dir, 1.5, 2.0);
    const quad = rect.map((w) => project(truth, w)!);
    for (const q of [quad, [quad[0]!, quad[3]!, quad[2]!, quad[1]!]]) {
      const pose = solveFloorPose(q, k)!;
      expect(pose).not.toBeNull();
      close(pose.C[1] * 1.5, 1.6, 1e-6); // height, back in metres
      expect(pose.fitError).toBeLessThan(1e-6);
    }
  });

  it('reports a poor fit when the lens setting is wrong, and refuses collinear corners', () => {
    const truth = camera([1.6, 1.45, 4.2], [1.4, 0.2, 0.8]);
    const quad = floorRect([0.4, 0, 0.6], [0.9, 0, 0.436], 2.4, 1.8).map((w) => project(truth, w)!);
    const wrong = solveFloorPose(quad, { ...K, f: K.f * 0.45 })!;
    expect(wrong.fitError).toBeGreaterThan(0.002);
    expect(
      solveFloorPose(
        [
          [0, 0],
          [100, 100],
          [200, 200],
          [50, 400],
        ],
        K,
      ),
    ).toBeNull();
  });

  it('gives three.js camera axes that are orthonormal with -z looking at the floor', () => {
    const truth = camera([1.6, 1.45, 4.2], [1.4, 0.2, 0.8]);
    const c = threeCamera(truth);
    close(dot(c.x, c.y), 0);
    close(dot(c.x, cross(c.y, c.z)), 1);
    expect(c.z[1]).toBeGreaterThan(0); // looking down means -z points down, so +z points up
    close(c.fovY, (2 * Math.atan(H / 2 / K.f) * 180) / Math.PI);
  });
});

describe('surfaces', () => {
  const pose = camera([2, 1.5, 5], [2, 0.4, 1]);

  it('maps image points onto the floor and back', () => {
    const w: Vec3 = [1.3, 0, 2.2];
    const p = project(pose, w)!;
    const back = unproject(pose, p, FLOOR_PLANE)!;
    for (let i = 0; i < 3; i++) close(back[i]!, w[i]!, 1e-9);
    // Above the horizon (top of the image here) the ray never meets the floor.
    expect(unproject(pose, [800, 0], FLOOR_PLANE)).toBeNull();
  });

  it('keeps floor outlines below the horizon and within the depth limit', () => {
    const [a, b, c] = visibleHalfPlane(pose, FLOOR_PLANE, 30);
    const near = project(pose, [2, 0, 3])!;
    const far = project(pose, [2, 0, -40])!;
    expect(a * near[0] + b * near[1] + c).toBeGreaterThan(0);
    expect(a * far[0] + b * far[1] + c).toBeLessThan(0);
    const clipped = clipToPlane(
      pose,
      [
        [0, 0],
        [W, 0],
        [W, H],
        [0, H],
      ],
      FLOOR_PLANE,
      30,
    );
    expect(clipped.length).toBeGreaterThanOrEqual(4);
    for (const p of clipped) expect(unproject(pose, p, FLOOR_PLANE)).not.toBeNull();
  });

  it('stands walls on floor lines, facing the camera, with u left to right', () => {
    const back = wallFrame(pose, { p1: project(pose, [3, 0, 0])!, p2: project(pose, [1, 0, 0])! })!;
    close(back.plane.n[2], 1, 1e-9);
    close(back.u[0], 1, 1e-9);
    close(back.origin[0], 1, 1e-9); // the left point is the origin, whichever was given first
    const left = wallFrame(pose, { p1: project(pose, [0.5, 0, 0])!, p2: project(pose, [0.5, 0, 3])! })!;
    close(left.plane.n[0], 1, 1e-9);
    close(left.u[2], -1, 1e-9); // seen from inside, the left wall runs from the camera side to the back
    // A point 1 m up the back wall, 0.5 m from its origin.
    const p = project(pose, [1.5, 1, 0])!;
    const uv = outlineOnSurface(pose, back, [p])![0]!;
    close(uv[0], 500, 1e-6);
    close(uv[1], 1000, 1e-6);
  });

  it('measures an outline on the floor in true millimetres', () => {
    const sq = [
      [1, 0, 1],
      [2, 0, 1],
      [2, 0, 2],
      [1, 0, 2],
    ].map((w) => project(pose, w as Vec3)!);
    const uv = outlineOnSurface(pose, FLOOR_FRAME, sq)!;
    close(area(uv) / 1e6, 1, 1e-9);
    // And back: projecting the surface square lands on the same image points.
    const img = projectSurfacePolygon(pose, FLOOR_FRAME, uv);
    expect(img).toHaveLength(4);
    for (let i = 0; i < 4; i++) close(Math.hypot(img[i]![0] - sq[i]![0], img[i]![1] - sq[i]![1]), 0, 1e-6);
  });

  it('cuts projected surfaces at the camera and the image edges', () => {
    // A floor strip running from far away to behind the camera.
    const img = projectSurfacePolygon(pose, FLOOR_FRAME, [
      [1500, 2000],
      [2500, 2000],
      [2500, -8000],
      [1500, -8000],
    ]);
    expect(img.length).toBeGreaterThanOrEqual(3);
    for (const [x, y] of img) {
      expect(x).toBeGreaterThanOrEqual(-1e-6);
      expect(x).toBeLessThanOrEqual(W + 1e-6);
      expect(y).toBeGreaterThanOrEqual(-1e-6);
      expect(y).toBeLessThanOrEqual(H + 1e-6);
    }
  });
});

describe('polygon helpers', () => {
  const sq: Pt[] = [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ];
  it('clips, tests simplicity and containment', () => {
    expect(area(clipHalfPlane(sq, 1, 0, -4))).toBeCloseTo(60);
    expect(isSimplePolygon(sq)).toBe(true);
    expect(isSimplePolygon([sq[0]!, sq[2]!, sq[1]!, sq[3]!])).toBe(false);
    expect(pointInPolygon([5, 5], sq)).toBe(true);
    expect(pointInPolygon([15, 5], sq)).toBe(false);
  });
});
