/** A synthetic box room seen by a pinhole camera: shared by the detection tests. */
import type { Pt } from '@/domain/homography';
import { pointInPolygon } from '@/domain/polygon';
import { FLOOR_FRAME, focalPx, projectSurfacePolygon, type Pose, type Vec3 } from '@/domain/pose';
import type { BinaryMask } from '@/domain/masks';

export const W = 1024;
export const H = 768;
export const F = focalPx(W, H, 26);

/** Camera at `eye` looking at `target` with no roll (world Y up). */
export function camera(eye: Vec3, target: Vec3): Pose {
  const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const n = (a: Vec3): Vec3 => {
    const l = Math.hypot(...a);
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  const d = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const z = n(sub(target, eye));
  const x = n(cross(z, [0, 1, 0]));
  const y = cross(z, x);
  return {
    K: { f: F, width: W, height: H },
    R: [...x, ...y, ...z],
    t: [-d(x, eye), -d(y, eye), -d(z, eye)],
    C: eye,
    a: 1,
    b: 1,
    fitError: 0,
  };
}

/** Floor mask (half resolution) of a box room x ∈ [0, L], z ∈ [0, D], minus optional occluders (photo pixels). */
export function floorMask(
  pose: Pose,
  L: number,
  D: number,
  occluders: [number, number, number, number][] = [],
): BinaryMask {
  const floor = projectSurfacePolygon(pose, FLOOR_FRAME, [
    [0, 0],
    [L * 1000, 0],
    [L * 1000, -D * 1000],
    [0, -D * 1000],
  ]);
  const w = W / 2;
  const h = H / 2;
  const data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p: Pt = [(x + 0.5) * 2, (y + 0.5) * 2];
      const hidden = occluders.some(
        ([x0, y0, x1, y1]) => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1,
      );
      data[y * w + x] = !hidden && pointInPolygon(p, floor) ? 1 : 0;
    }
  }
  return { width: w, height: h, data };
}
