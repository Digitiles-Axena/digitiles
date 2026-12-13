/**
 * Camera pose for photo mode, solved from four floor corners the customer marks on a photo.
 *
 * The four corners are a real rectangle on the floor (for example where the floor meets the walls, or the edges
 * of a rug). With the camera's focal length known (from the photo's EXIF data, or a typical phone lens), the
 * homography from that rectangle to the image gives the camera's rotation and position (Zhang's method), and the
 * rectangle's proportions. One known length then gives the scale.
 *
 * Conventions
 * - Image: pixels, x right, y down. Camera (OpenCV style): x right, y down, z forward.
 * - World: metres once scaled. Y is up and the floor is Y = 0. The origin is the first corner (top left on screen,
 *   normally back left), X runs along the first edge (to the second corner) and Z along the last edge (towards the
 *   fourth corner, normally towards the camera).
 * - Floor surface coordinates (mm): u = X, v = −Z, as in the 3D room (v runs towards the back wall).
 * - Wall surface coordinates (mm): u runs left to right as seen from the camera side, v up from the floor.
 */
import { solveHomography, type Pt } from './homography';
import { clipHalfPlane, clipRect, dedupe, signedArea } from './polygon';

export type Vec3 = [number, number, number];

export interface Intrinsics {
  /** Focal length in pixels (square pixels, principal point at the image centre). */
  f: number;
  width: number;
  height: number;
}

export interface Pose {
  K: Intrinsics;
  /** World → camera rotation, row-major 3x3. */
  R: number[];
  t: Vec3;
  /** Camera centre in world coordinates. */
  C: Vec3;
  /** Size of the marked rectangle in world units: a along X (first edge), b along Z. */
  a: number;
  b: number;
  /** Largest distance between a marked corner and the solved rectangle's corner, as a share of the image diagonal. */
  fitError: number;
}

export type FloorEdge = 'back' | 'right' | 'front' | 'left';
export const FLOOR_EDGES: readonly FloorEdge[] = ['back', 'right', 'front', 'left'];

/** Typical phone main camera (35 mm-equivalent focal length). */
export const DEFAULT_FOCAL35 = 26;
export const LENS_PRESETS = { ultrawide: 13, main: 26, zoom: 52 } as const;
const FULL_FRAME_DIAGONAL = Math.hypot(36, 24);

/** Focal length in pixels from a 35 mm-equivalent focal length (defined on the diagonal). */
export const focalPx = (width: number, height: number, focal35: number) =>
  (focal35 / FULL_FRAME_DIAGONAL) * Math.hypot(width, height);

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const norm = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3): Vec3 => mul(a, 1 / norm(a));
const row = (R: number[], i: number): Vec3 => [R[i * 3]!, R[i * 3 + 1]!, R[i * 3 + 2]!];
/** R · v */
const rot = (R: number[], v: Vec3): Vec3 => [dot(row(R, 0), v), dot(row(R, 1), v), dot(row(R, 2), v)];
/** Rᵀ · v */
const rotT = (R: number[], v: Vec3): Vec3 =>
  add(add(mul(row(R, 0), v[0]), mul(row(R, 1), v[1])), mul(row(R, 2), v[2]));

/** Puts the corners in screen-clockwise order, keeping the first corner first. */
export function orderQuad(quad: readonly Pt[]): Pt[] {
  return signedArea(quad) >= 0 ? [...quad] : [quad[0]!, quad[3]!, quad[2]!, quad[1]!];
}

/**
 * Solves the camera from four image corners of a floor rectangle (any order around the shape; the first corner
 * becomes the origin). The rectangle's first edge has length 1 in the result; use `scalePose` for metres.
 * Returns null when the corners cannot be a rectangle seen from above (collinear points, or a solution with the
 * camera below the floor).
 */
export function solveFloorPose(quadIn: readonly Pt[], K: Intrinsics): Pose | null {
  if (quadIn.length !== 4) return null;
  const quad = orderQuad(quadIn);
  const H = solveHomography(
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    quad,
  );
  if (!H) return null;
  const cx = K.width / 2;
  const cy = K.height / 2;
  // M = K⁻¹ H, column by column.
  const col = (j: number): Vec3 => [
    (H[j]! - cx * H[6 + j]!) / K.f,
    (H[3 + j]! - cy * H[6 + j]!) / K.f,
    H[6 + j]!,
  ];
  let m1 = col(0);
  let m2 = col(1);
  let m3 = col(2);
  // The rectangle must lie in front of the camera: its first corner (the plane origin) has camera z > 0.
  if (m3[2] < 0) {
    m1 = mul(m1, -1);
    m2 = mul(m2, -1);
    m3 = mul(m3, -1);
  }
  const n1 = norm(m1);
  const n2 = norm(m2);
  if (!(n1 > 1e-12 && n2 > 1e-12)) return null;
  // Nearest orthonormal pair to the measured axes, split evenly between them.
  const r1n = mul(m1, 1 / n1);
  const r2n = mul(m2, 1 / n2);
  const p = unit(add(r1n, r2n));
  const q = unit(sub(r1n, r2n));
  const r1 = mul(add(p, q), Math.SQRT1_2);
  const r2 = mul(sub(p, q), Math.SQRT1_2);
  const r3 = cross(r1, r2);
  const t = mul(m3, 1 / n1);
  // World axes: X = plane x, Y = −plane z (up), Z = plane y. World → camera rotation has columns r1, −r3, r2.
  const R = [r1[0], -r3[0], r2[0], r1[1], -r3[1], r2[1], r1[2], -r3[2], r2[2]];
  const C = mul(rotT(R, t), -1);
  if (!(C[1] > 0)) return null;
  const pose: Pose = { K, R, t, C, a: 1, b: n2 / n1, fitError: 0 };
  const corners: Vec3[] = [
    [0, 0, 0],
    [1, 0, 0],
    [1, 0, pose.b],
    [0, 0, pose.b],
  ];
  const diag = Math.hypot(K.width, K.height);
  pose.fitError = Math.max(
    ...corners.map((w, i) => {
      const pr = project(pose, w);
      return pr ? Math.hypot(pr[0] - quad[i]![0], pr[1] - quad[i]![1]) / diag : Infinity;
    }),
  );
  return pose;
}

export interface FocalEstimate {
  /** Best 35 mm-equivalent focal length, or null when the corners cannot tell (for example a square-on view). */
  focal35: number | null;
  fitError: number;
}

/**
 * Estimates the lens from the corners alone, for photos without EXIF data: the focal length at which the corners
 * fit a rectangle best. Views where the fit hardly changes with the lens (one pair of edges parallel in the
 * image) give no estimate.
 */
export function estimateFocal35(
  quad: readonly Pt[],
  width: number,
  height: number,
  range: [number, number] = [12, 90],
): FocalEstimate {
  const fit = (f35: number) =>
    solveFloorPose(quad, { f: focalPx(width, height, f35), width, height })?.fitError ?? Infinity;
  const lo = Math.log(range[0]);
  const hi = Math.log(range[1]);
  const n = 48;
  let best = 0;
  const errs: number[] = [];
  for (let i = 0; i <= n; i++) {
    errs.push(fit(Math.exp(lo + ((hi - lo) * i) / n)));
    if (errs[i]! < errs[best]!) best = i;
  }
  // Golden-section refinement around the best sample.
  let a = lo + ((hi - lo) * Math.max(0, best - 1)) / n;
  let b = lo + ((hi - lo) * Math.min(n, best + 1)) / n;
  const g = (Math.sqrt(5) - 1) / 2;
  for (let i = 0; i < 30; i++) {
    const c = b - g * (b - a);
    const d = a + g * (b - a);
    if (fit(Math.exp(c)) < fit(Math.exp(d))) b = d;
    else a = c;
  }
  const f35 = Math.exp((a + b) / 2);
  const err = fit(f35);
  const finite = errs.filter(Number.isFinite);
  const spread = finite.length ? Math.max(...finite) - err : 0;
  // A sharp minimum inside the range, clearly better than the ends.
  const atEdge = best === 0 || best === n;
  if (!Number.isFinite(err) || atEdge || spread < 0.01 || err > 0.02) return { focal35: null, fitError: err };
  return { focal35: Math.round(f35 * 10) / 10, fitError: err };
}

/** Scales the world (camera position and rectangle) by k. The image does not change. */
export function scalePose(pose: Pose, k: number): Pose {
  return { ...pose, t: mul(pose.t, k), C: mul(pose.C, k), a: pose.a * k, b: pose.b * k };
}

/** Length of one edge of the marked rectangle, in world units. */
export const edgeLength = (pose: Pose, edge: FloorEdge) =>
  edge === 'back' || edge === 'front' ? pose.a : pose.b;

/** World corners of the marked rectangle, in the order of the (screen-clockwise) quad. */
export function rectCorners(pose: Pose): Vec3[] {
  return [
    [0, 0, 0],
    [pose.a, 0, 0],
    [pose.a, 0, pose.b],
    [0, 0, pose.b],
  ];
}

export const toCamera = (pose: Pose, w: Vec3): Vec3 => add(rot(pose.R, w), pose.t);

/** Image point of a world point, or null when it is not in front of the camera. */
export function project(pose: Pose, w: Vec3): Pt | null {
  const c = toCamera(pose, w);
  if (c[2] <= 1e-9) return null;
  return [(pose.K.f * c[0]) / c[2] + pose.K.width / 2, (pose.K.f * c[1]) / c[2] + pose.K.height / 2];
}

/** World direction of the ray through an image point (not normalised; its camera z is 1). */
export function rayDir(pose: Pose, [x, y]: Pt): Vec3 {
  const d: Vec3 = [(x - pose.K.width / 2) / pose.K.f, (y - pose.K.height / 2) / pose.K.f, 1];
  return rotT(pose.R, d);
}

/** A plane n · w = d in world coordinates. */
export interface Plane {
  n: Vec3;
  d: number;
}

export const FLOOR_PLANE: Plane = { n: [0, 1, 0], d: 0 };

/** Where the ray through an image point meets a plane in front of the camera, or null. */
export function unproject(pose: Pose, p: Pt, plane: Plane): Vec3 | null {
  const dir = rayDir(pose, p);
  const den = dot(plane.n, dir);
  if (Math.abs(den) < 1e-12) return null;
  const s = (plane.d - dot(plane.n, pose.C)) / den;
  if (!(s > 0)) return null;
  return add(pose.C, mul(dir, s));
}

/**
 * The half-plane of image points whose rays meet the plane in front of the camera and no deeper than `maxDepth`
 * (world units, along the camera axis), as a·x + b·y + c ≥ 0. Clipping an outline with it keeps the outline below
 * the floor's horizon, where every point can be mapped onto the floor.
 */
export function visibleHalfPlane(pose: Pose, plane: Plane, maxDepth: number): [number, number, number] {
  const k = plane.d - dot(plane.n, pose.C);
  const m = rot(pose.R, plane.n); // plane normal in camera coordinates
  const { f, width, height } = pose.K;
  const cx = width / 2;
  const cy = height / 2;
  // Depth along the axis is k / (m · v) with v = ((x − cx)/f, (y − cy)/f, 1); require (m · v)/k ≥ 1/maxDepth.
  return [m[0] / (f * k), m[1] / (f * k), (m[2] - (m[0] * cx) / f - (m[1] * cy) / f) / k - 1 / maxDepth];
}

export function clipToPlane(pose: Pose, poly: readonly Pt[], plane: Plane, maxDepth: number): Pt[] {
  const [a, b, c] = visibleHalfPlane(pose, plane, maxDepth);
  // Normalise so the small margin below is in pixels.
  const s = Math.hypot(a, b) || 1;
  return dedupe(clipHalfPlane(poly, a / s, b / s, c / s - 0.5));
}

/* ---------- Surfaces ---------- */

export interface WallBase {
  /** Two image points on the line where the wall meets the floor. */
  p1: Pt;
  p2: Pt;
}

/** A surface's plane and its millimetre coordinate frame. */
export interface SurfaceFrame {
  plane: Plane;
  origin: Vec3;
  /** World direction of +u and +v (unit vectors). */
  u: Vec3;
  v: Vec3;
}

export const FLOOR_FRAME: SurfaceFrame = {
  plane: FLOOR_PLANE,
  origin: [0, 0, 0],
  u: [1, 0, 0],
  v: [0, 0, -1],
};

/**
 * The vertical wall standing on a floor line through two image points. Its normal faces the camera, u runs left
 * to right as seen from the camera side and v up, with u = 0 at the left base point. Null when a base point is
 * not on the visible floor or the two points coincide.
 */
export function wallFrame(pose: Pose, base: WallBase): SurfaceFrame | null {
  const a = unproject(pose, base.p1, FLOOR_PLANE);
  const b = unproject(pose, base.p2, FLOOR_PLANE);
  if (!a || !b) return null;
  const along = sub(b, a);
  along[1] = 0;
  if (norm(along) < 1e-9) return null;
  const up: Vec3 = [0, 1, 0];
  let n = unit(cross(along, up));
  if (dot(n, sub(pose.C, a)) < 0) n = mul(n, -1);
  const u = cross(up, n);
  const origin = dot(u, sub(b, a)) >= 0 ? a : b;
  return { plane: { n, d: dot(n, origin) }, origin, u, v: up };
}

/** Surface coordinates in mm of a world point on the surface. */
export function surfaceUv(frame: SurfaceFrame, w: Vec3): Pt {
  const d = sub(w, frame.origin);
  return [dot(d, frame.u) * 1000, dot(d, frame.v) * 1000];
}

/** World point of surface coordinates (mm). */
export function surfacePoint(frame: SurfaceFrame, [u, v]: Pt): Vec3 {
  return add(frame.origin, add(mul(frame.u, u / 1000), mul(frame.v, v / 1000)));
}

/**
 * Projects a polygon given in surface coordinates (mm) into the image: clipped to points in front of the camera,
 * then to the image. Used for default outlines and the perspective grid.
 */
export function projectSurfacePolygon(pose: Pose, frame: SurfaceFrame, uv: readonly Pt[]): Pt[] {
  const near = 0.05;
  // Clip in camera space against z ≥ near, working in surface coordinates (the map is affine there).
  const depth = (p: Pt) => toCamera(pose, surfacePoint(frame, p))[2];
  const o = depth([0, 0]);
  const du = depth([1, 0]) - o;
  const dv = depth([0, 1]) - o;
  const front = clipHalfPlane(uv, du, dv, o - near);
  const img = front.map((p) => project(pose, surfacePoint(frame, p))).filter((p): p is Pt => p !== null);
  return dedupe(clipRect(img, pose.K.width, pose.K.height));
}

/** A segment in surface coordinates (mm) in the image, cut at the camera; null when wholly behind it. */
export function projectSurfaceSegment(pose: Pose, frame: SurfaceFrame, a: Pt, b: Pt): [Pt, Pt] | null {
  const near = 0.05;
  const za = toCamera(pose, surfacePoint(frame, a))[2] - near;
  const zb = toCamera(pose, surfacePoint(frame, b))[2] - near;
  if (za < 0 && zb < 0) return null;
  const cut = (p: Pt, q: Pt, zp: number, zq: number): Pt => {
    const k = zp / (zp - zq);
    return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  };
  const a2 = za < 0 ? cut(a, b, za, zb) : a;
  const b2 = zb < 0 ? cut(b, a, zb, za) : b;
  const pa = project(pose, surfacePoint(frame, a2));
  const pb = project(pose, surfacePoint(frame, b2));
  return pa && pb ? [pa, pb] : null;
}

/** Image outline mapped onto a surface: surface coordinates (mm) of each point, or null if one misses. */
export function outlineOnSurface(pose: Pose, frame: SurfaceFrame, outline: readonly Pt[]): Pt[] | null {
  const out: Pt[] = [];
  for (const p of outline) {
    const w = unproject(pose, p, frame.plane);
    if (!w) return null;
    out.push(surfaceUv(frame, w));
  }
  return out;
}

/** Camera placement for a three.js PerspectiveCamera (which looks down its −z axis, y up). */
export function threeCamera(pose: Pose): {
  position: Vec3;
  x: Vec3;
  y: Vec3;
  z: Vec3;
  fovY: number;
  aspect: number;
} {
  return {
    position: pose.C,
    x: row(pose.R, 0),
    y: mul(row(pose.R, 1), -1),
    z: mul(row(pose.R, 2), -1),
    fovY: (2 * Math.atan(pose.K.height / 2 / pose.K.f) * 180) / Math.PI,
    aspect: pose.K.width / pose.K.height,
  };
}
