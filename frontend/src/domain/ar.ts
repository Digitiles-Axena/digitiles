/**
 * Live AR maths (documentation/visualizer/03-ar-spec.md, "A. Live AR"). Pure: no three.js or WebXR objects, so it
 * is unit-tested on its own.
 *
 * Conventions
 * - World: the WebXR reference space ('local-floor' or 'local'): metres, Y up, right-handed.
 * - The marked floor has a floor frame: origin O on the floor (the first mark), e1 a horizontal unit vector (along
 *   the first edge) and e2 = up × e1. Floor coordinates are millimetres, u along e1 and v along e2: the 3D room's and
 *   photo mode's floor convention (u = X, v = −Z), so the same tile layouts apply.
 * - Matrices are WebXR's: 4 × 4, column-major (`XRRigidTransform.matrix`, `XRView.projectionMatrix`).
 * - Image: pixels, x right, y down.
 */
import type { Pt } from './homography';
import type { PhotoSetup } from './photo-scene';
import { area, clipHalfPlane, clipRect, dedupe, isSimplePolygon } from './polygon';
import { SCALE_LIMITS } from './photo-scene';
import { longSide, patternAngle, shortSide, type TileLayout } from './tiling';

export type V3 = readonly [number, number, number];

export interface FloorFrame {
  origin: V3;
  /** Horizontal unit vector: the floor's u axis. */
  e1: V3;
}

export const AR_LIMITS = {
  maxPoints: 12,
  /** Marks closer than this to the previous one are refused (a double tap). */
  minEdgeMm: 100,
  /** A mark this close to the first one closes the outline. */
  closeMm: 200,
  /** The shortcut patch around a point: 2 m × 2 m. */
  patchMm: 2000,
  minAreaM2: 0.1,
} as const;

/** Without any floor found for this long, the "No floor found" state appears. */
export const NO_FLOOR_MS = 20_000;

/** Hit-test results whose up axis is within about 25° of vertical count as floor. */
export const HORIZONTAL_MIN_COS = 0.9;

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const xz = (p: V3): Pt => [p[0], p[2]];

/** e2 = up × e1. */
export const e2Of = (f: FloorFrame): V3 => [f.e1[2], 0, -f.e1[0]];

/** The horizontal part of a direction, normalised; null when it points straight up or down. */
export function horizontal(dir: V3): V3 | null {
  const n = Math.hypot(dir[0], dir[2]);
  return n < 1e-6 ? null : [dir[0] / n, 0, dir[2] / n];
}

/** The floor frame for a set of marks: origin at the first, u along the first edge (or `heading` with one mark). */
export function frameFor(points: readonly V3[], heading: V3): FloorFrame | null {
  const o = points[0];
  if (!o) return null;
  const along = points[1] ? horizontal(sub(points[1], o)) : null;
  return { origin: [o[0], o[1], o[2]], e1: along ?? horizontal(heading) ?? [1, 0, 0] };
}

/** World point → floor coordinates (mm). */
export function toFloor(f: FloorFrame, p: V3): Pt {
  const d = sub(p, f.origin);
  return [dot(d, f.e1) * 1000, dot(d, e2Of(f)) * 1000];
}

/** Floor coordinates (mm) → world point on the floor plane. */
export function fromFloor(f: FloorFrame, [u, v]: Pt): V3 {
  const e2 = e2Of(f);
  return [
    f.origin[0] + (f.e1[0] * u + e2[0] * v) / 1000,
    f.origin[1],
    f.origin[2] + (f.e1[2] * u + e2[2] * v) / 1000,
  ];
}

/** Floor area inside the marks, m² (marks are on one level). */
export const outlineAreaM2 = (points: readonly V3[]) => area(points.map(xz));

export type MarkStatus = 'added' | 'closed' | 'too-close' | 'crossing' | 'full' | 'too-small';

export interface MarkResult {
  points: V3[];
  closed: boolean;
  status: MarkStatus;
}

function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(c, d, a);
  const d2 = o(c, d, b);
  const d3 = o(a, b, c);
  const d4 = o(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** Closes the outline when it is a proper area (three or more marks, no crossing edges, not tiny). */
export function closeMarks(points: readonly V3[]): MarkResult {
  const list = [...points];
  if (list.length < 3) return { points: list, closed: false, status: 'too-small' };
  const poly = list.map(xz);
  if (!isSimplePolygon(poly)) return { points: list, closed: false, status: 'crossing' };
  if (area(poly) < AR_LIMITS.minAreaM2) return { points: list, closed: false, status: 'too-small' };
  return { points: list, closed: true, status: 'closed' };
}

/**
 * Adds a mark. All marks sit at the first mark's height (one floor level). A mark near the first closes the
 * outline; marks that double up, cross an earlier edge or exceed the limit are refused with a reason.
 */
export function addMark(points: readonly V3[], p: V3): MarkResult {
  const list = [...points];
  const first = list[0];
  const q: V3 = first ? [p[0], first[1], p[2]] : [p[0], p[1], p[2]];
  const n = list.length;
  const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[2] - b[2]) * 1000;
  if (first && n >= 3 && dist(q, first) <= AR_LIMITS.closeMm) return closeMarks(list);
  if (n >= 1 && dist(q, list[n - 1]!) < AR_LIMITS.minEdgeMm)
    return { points: list, closed: false, status: 'too-close' };
  if (n >= AR_LIMITS.maxPoints) return { points: list, closed: false, status: 'full' };
  if (n >= 3) {
    const a = xz(list[n - 1]!);
    const b = xz(q);
    for (let i = 0; i < n - 2; i++)
      if (segmentsCross(a, b, xz(list[i]!), xz(list[i + 1]!)))
        return { points: list, closed: false, status: 'crossing' };
  }
  return { points: [...list, q], closed: false, status: 'added' };
}

/** The shortcut: a 2 m × 2 m square centred on a floor point, its first edge along `heading`. Already closed. */
export function patchAround(centre: V3, heading: V3, sizeMm: number = AR_LIMITS.patchMm): V3[] {
  const e1 = horizontal(heading) ?? ([1, 0, 0] as V3);
  const f: FloorFrame = { origin: centre, e1 };
  const h = sizeMm / 2;
  return [fromFloor(f, [-h, -h]), fromFloor(f, [h, -h]), fromFloor(f, [h, h]), fromFloor(f, [-h, h])];
}

/**
 * Keeps the tiles on the floor: when the latest hit-test disagrees with the floor's height by more than 2 cm per
 * metre of distance from the viewer (at least 2 cm), returns the correction in metres, otherwise null.
 */
export function floorCorrection(floorY: number, hitY: number, distanceM: number): number | null {
  const dy = hitY - floorY;
  return Math.abs(dy) > 0.02 * Math.max(1, distanceM) ? dy : null;
}

/** True when a hit-test pose (column-major matrix) faces up: a floor or other horizontal surface. */
export function isHorizontal(m: ArrayLike<number>): boolean {
  // The pose's Y axis is the surface normal: the second column.
  const n = Math.hypot(m[4]!, m[5]!, m[6]!);
  return n > 0 && m[5]! / n >= HORIZONTAL_MIN_COS;
}

/* ---------- Camera ---------- */

/** One camera view: the output image size, the view's projection and its pose in the world. */
export interface ArView {
  width: number;
  height: number;
  projection: ArrayLike<number>;
  transform: ArrayLike<number>;
}

const NEAR_M = 0.05;
/** The snapshot's floor square is centred at most this far from the viewer (horizontally). */
const MAX_SNAPSHOT_DISTANCE_M = 5;
const FULL_FRAME_DIAGONAL = Math.hypot(36, 24);

/** World → camera space (camera looks along −Z). */
export function toCameraSpace(view: ArView, p: V3): V3 {
  const m = view.transform;
  const d: V3 = [p[0] - m[12]!, p[1] - m[13]!, p[2] - m[14]!];
  return [
    d[0] * m[0]! + d[1] * m[1]! + d[2] * m[2]!,
    d[0] * m[4]! + d[1] * m[5]! + d[2] * m[6]!,
    d[0] * m[8]! + d[1] * m[9]! + d[2] * m[10]!,
  ];
}

/** World point → image pixel; null behind (or too close to) the camera. */
export function projectToImage(view: ArView, p: V3): Pt | null {
  const [x, y, z] = toCameraSpace(view, p);
  if (z > -NEAR_M) return null;
  const P = view.projection;
  const w = P[3]! * x + P[7]! * y + P[11]! * z + P[15]!;
  const nx = (P[0]! * x + P[4]! * y + P[8]! * z + P[12]!) / w;
  const ny = (P[1]! * x + P[5]! * y + P[9]! * z + P[13]!) / w;
  return [((nx + 1) / 2) * view.width, ((1 - ny) / 2) * view.height];
}

/** The floor point (at height `floorY`) seen at an image pixel, or null above the horizon. */
export function floorPointAt(view: ArView, [px, py]: Pt, floorY: number): V3 | null {
  const P = view.projection;
  const nx = (px / view.width) * 2 - 1;
  const ny = 1 - (py / view.height) * 2;
  // Camera-space direction at depth −1 (perspective projection: P[8], P[9] hold the principal point offset).
  const c: V3 = [(nx + P[8]!) / P[0]!, (ny + P[9]!) / P[5]!, -1];
  const m = view.transform;
  const dir: V3 = [
    m[0]! * c[0] + m[4]! * c[1] + m[8]! * c[2],
    m[1]! * c[0] + m[5]! * c[1] + m[9]! * c[2],
    m[2]! * c[0] + m[6]! * c[1] + m[10]! * c[2],
  ];
  if (Math.abs(dir[1]) < 1e-9) return null;
  const s = (floorY - m[13]!) / dir[1];
  if (s <= 0) return null;
  return [m[12]! + dir[0] * s, floorY, m[14]! + dir[2] * s];
}

/** The view's lens as a 35 mm-equivalent focal length (on the diagonal, as photo mode uses it). */
export function arFocal35(view: ArView): number {
  const fx = (view.projection[0]! * view.width) / 2;
  const fy = (view.projection[5]! * view.height) / 2;
  return (((fx + fy) / 2) * FULL_FRAME_DIAGONAL) / Math.hypot(view.width, view.height);
}

/* ---------- Snapshot → photo design ---------- */

/** Pattern repeat vectors in surface coordinates (mm): shifting the offset by one changes nothing but faces. */
export function patternLattice(layout: TileLayout): [Pt, Pt] {
  const g = Math.max(0, layout.groutMm);
  const L = longSide(layout) + g;
  const S = shortSide(layout) + g;
  const q: [Pt, Pt] =
    layout.pattern === 'herringbone'
      ? [
          [S, S],
          [L, -L],
        ]
      : layout.pattern === 'brick-half'
        ? [
            [L, 0],
            [0, 2 * S],
          ]
        : layout.pattern === 'brick-third'
          ? [
              [L, 0],
              [0, 3 * S],
            ]
          : [
              [L, 0],
              [0, S],
            ];
  const a = (patternAngle(layout.pattern, layout.orientation) * Math.PI) / 180;
  const rot = ([x, y]: Pt): Pt => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  return [rot(q[0]), rot(q[1])];
}

/** The equivalent pattern offset inside one repeat (so it stays small after moving the origin). */
export function reduceOffset(layout: TileLayout, [u, v]: Pt): Pt {
  const [A, B] = patternLattice(layout);
  const det = A[0] * B[1] - A[1] * B[0];
  if (Math.abs(det) < 1e-9) return [u, v];
  let a = (u * B[1] - v * B[0]) / det;
  let b = (A[0] * v - A[1] * u) / det;
  a -= Math.floor(a);
  b -= Math.floor(b);
  return [a * A[0] + b * B[0], a * A[1] + b * B[1]];
}

export interface ArSnapshotSetup {
  /** Photo mode marks for the camera image: a floor square, its size, the lens and the outline. */
  setup: PhotoSetup;
  /**
   * Where photo mode's floor origin sits in AR floor coordinates. A tile offset (u, v) in AR becomes
   * `reduceOffset(layout, [u − shift[0], v − shift[1]])` in the photo design, so the tiles line up.
   */
  shift: Pt;
}

/**
 * Turns a live AR view into photo mode marks, so a snapshot can be saved and edited later as a photo design.
 *
 * Photo mode solves its camera from four image corners of a real floor rectangle and one known length. Tracking
 * already knows both, so a square on the marked floor is chosen (along the tile axes, as large as fits inside the
 * picture with a margin, centred within 5 m) and projected. Its first corner and edge become photo mode's origin and u axis, which keeps
 * the tile directions. The outline is projected too. Null when no square of at least 20 cm fits in view.
 */
export function snapshotSetup(
  view: ArView,
  frame: FloorFrame,
  outline: readonly Pt[],
): ArSnapshotSetup | null {
  const W = view.width;
  const H = view.height;
  const margin = 0.04 * Math.min(W, H);
  const inside = (p: Pt | null) =>
    !!p && p[0] >= margin && p[0] <= W - margin && p[1] >= margin && p[1] <= H - margin;
  // Corner order: far left, far right, near right, near left in floor coordinates (u right, v away), so the first
  // edge runs along u and the last one against v, as in photo mode's frame (v = −Z).
  const corners = ([cu, cv]: Pt, s: number): Pt[] => [
    [cu - s / 2, cv + s / 2],
    [cu + s / 2, cv + s / 2],
    [cu + s / 2, cv - s / 2],
    [cu - s / 2, cv - s / 2],
  ];
  const fits = (c: Pt, s: number) =>
    corners(c, s).every((uv) => inside(projectToImage(view, fromFloor(frame, uv))));

  const centres: Pt[] = [];
  if (outline.length >= 3) {
    const n = outline.length;
    centres.push([outline.reduce((a, p) => a + p[0], 0) / n, outline.reduce((a, p) => a + p[1], 0) / n]);
  }
  for (const fy of [0.62, 0.75, 0.88]) {
    const w = floorPointAt(view, [W / 2, H * fy], frame.origin[1]);
    if (w) centres.push(toFloor(frame, w));
  }
  // Only floor near the viewer: far away, a small error in the marks becomes a large one in the photo solve.
  const eye: V3 = [view.transform[12]!, frame.origin[1], view.transform[14]!];
  const nearby = centres.filter((c) => {
    const w = fromFloor(frame, c);
    return Math.hypot(w[0] - eye[0], w[2] - eye[2]) <= MAX_SNAPSHOT_DISTANCE_M;
  });
  let best: { c: Pt; s: number } | null = null;
  for (const c of nearby) {
    if (!fits(c, SCALE_LIMITS.minMm)) continue;
    let lo: number = SCALE_LIMITS.minMm;
    let hi = 6000;
    if (fits(c, hi)) lo = hi;
    for (let i = 0; i < 24 && hi - lo > 1; i++) {
      const mid = (lo + hi) / 2;
      if (fits(c, mid)) lo = mid;
      else hi = mid;
    }
    const s = Math.floor(lo);
    if (!best || s > best.s) best = { c, s };
  }
  if (!best) return null;
  const quad = corners(best.c, best.s).map((uv) => projectToImage(view, fromFloor(frame, uv))!);

  // The outline in the image: cut in front of the camera (depth is affine on the floor), projected, cut to the image.
  const depth = (uv: Pt) => -toCameraSpace(view, fromFloor(frame, uv))[2];
  const o = depth([0, 0]);
  const front = clipHalfPlane(outline, depth([1, 0]) - o, depth([0, 1]) - o, o - NEAR_M * 2);
  const img = dedupe(
    clipRect(
      front.map((uv) => projectToImage(view, fromFloor(frame, uv))).filter((p): p is Pt => p !== null),
      W,
      H,
    ),
  );

  const [q0] = corners(best.c, best.s);
  return {
    setup: {
      width: W,
      height: H,
      focal35: Math.round(arFocal35(view) * 10) / 10,
      lens: 'exif',
      quad,
      scale: { edge: 'back', mm: best.s },
      bases: {},
      outlines: img.length >= 3 ? { floor: img } : {},
      masks: {},
      prompts: {},
    },
    shift: [q0![0], q0![1]],
  };
}
