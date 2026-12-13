/**
 * Room layout from a depth estimate: the floor, up to three walls (left, back, right) and the ceiling as planes,
 * and from them the lines where walls meet the floor, each other and the ceiling, also where furniture hides them.
 *
 * The depth model gives relative inverse depth ("disparity", larger = nearer) known only up to scale and shift.
 * For a pinhole camera, inverse depth over any flat surface is a linear function of the pixel position, and that
 * stays true after scaling and shifting. So each surface is fitted as d = a·u + b·v + c (u, v: photo fractions), and
 * where two surfaces meet is the straight image line on which their functions are equal. No lens or room size is
 * needed. Which plane is which follows from how its depth changes down the photo compared with the floor's: walls
 * barely change (a level camera sees their inverse depth change only across), the ceiling changes the other way.
 *
 * Pure functions; the model runs in components/visualizer/detect/depth.worker.ts.
 */
import type { Line } from './auto-corners';
import type { Pt } from './homography';
import type { BinaryMask } from './masks';
import { clipHalfPlane, clipRect, dedupe } from './polygon';

/** Relative inverse depth, row-major from the top-left (any scale and shift; larger = nearer). */
export interface DepthMap {
  width: number;
  height: number;
  data: Float32Array;
}

/** d = a·u + b·v + c over photo fractions u, v ∈ [0, 1], on depth scaled to [0, 1]. */
export interface Plane {
  a: number;
  b: number;
  c: number;
}

export type WallSide = 'left' | 'back' | 'right';

export interface LayoutWall {
  side: WallSide;
  plane: Plane;
  /** Foot line: two photo points on the line where the wall meets the floor. */
  foot: [Pt, Pt];
  /** The wall's area in the photo (pixels): between its foot, its corners, the ceiling and the photo's edges. */
  outline: Pt[];
  /** Whether the ceiling line bounds the outline (otherwise the default wall height applies). */
  topFromCeiling: boolean;
}

export interface RoomLayout {
  floor: Plane;
  walls: LayoutWall[];
  ceiling: Plane | null;
  /** Foot lines as y = a·x + b (photo pixels), left to right, for the floor rectangle (`quadFromLines`). */
  footLines: Line[];
}

/** Long side of the depth map the layout works on (it uses about 100 cells across; more only costs transfer). */
export const DEPTH_SIZE = 192;

/** A depth map averaged down to at most `max` on the long side (unchanged when already that small). */
export function shrinkDepth(depth: DepthMap, max: number): DepthMap {
  const k = Math.min(1, max / Math.max(depth.width, depth.height));
  if (k >= 1) return depth;
  const width = Math.max(1, Math.round(depth.width * k));
  const height = Math.max(1, Math.round(depth.height * k));
  const data = new Float32Array(width * height);
  const n = new Float32Array(width * height);
  for (let y = 0; y < depth.height; y++) {
    const row = Math.min(height - 1, Math.floor((y / depth.height) * height)) * width;
    for (let x = 0; x < depth.width; x++) {
      const i = row + Math.min(width - 1, Math.floor((x / depth.width) * width));
      data[i]! += depth.data[y * depth.width + x]!;
      n[i]!++;
    }
  }
  for (let i = 0; i < data.length; i++) data[i] = n[i]! > 0 ? data[i]! / n[i]! : 0;
  return { width, height, data };
}

/** Cells across the photo; rows follow the aspect ratio. */
const GRID = 96;
/** Inlier distance on depth scaled to [0, 1]. */
const TAU = 0.012;
/** Least share of the cells for a wall or ceiling plane. */
const MIN_SHARE = 0.015;
/** A wall's change of depth down the photo, as a share of the floor's, stays under this (camera tilt). */
const WALL_TILT = 0.3;

interface Grid {
  w: number;
  h: number;
  d: Float32Array;
  floor: Float32Array;
  walls: Float32Array;
}

const U = (g: Grid, i: number) => ((i % g.w) + 0.5) / g.w;
const V = (g: Grid, i: number) => (Math.floor(i / g.w) + 0.5) / g.h;
const at = (p: Plane, u: number, v: number) => p.a * u + p.b * v + p.c;

/** Mask coverage (0–1) of each grid cell. */
function coverage(mask: BinaryMask | undefined, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h);
  if (!mask) return out;
  const n = new Float32Array(w * h);
  for (let y = 0; y < mask.height; y++)
    for (let x = 0; x < mask.width; x++) {
      const i = Math.floor((y / mask.height) * h) * w + Math.floor((x / mask.width) * w);
      n[i]!++;
      out[i]! += mask.data[y * mask.width + x]!;
    }
  for (let i = 0; i < out.length; i++) out[i] = n[i]! > 0 ? out[i]! / n[i]! : 0;
  return out;
}

function makeGrid(depth: DepthMap, floor: BinaryMask, walls: BinaryMask | undefined, aspect: number): Grid {
  const w = GRID;
  const h = Math.max(8, Math.round(GRID / aspect));
  const d = new Float32Array(w * h);
  const n = new Float32Array(w * h);
  for (let y = 0; y < depth.height; y++)
    for (let x = 0; x < depth.width; x++) {
      const i = Math.floor((y / depth.height) * h) * w + Math.floor((x / depth.width) * w);
      d[i]! += depth.data[y * depth.width + x]!;
      n[i]!++;
    }
  for (let i = 0; i < d.length; i++) d[i] = n[i]! > 0 ? d[i]! / n[i]! : 0;
  // Scale to [0, 1] between the 2nd and 98th percentiles, so TAU means the same on every photo.
  const sorted = Float32Array.from(d).sort();
  const lo = sorted[Math.floor(sorted.length * 0.02)]!;
  const hi = sorted[Math.floor(sorted.length * 0.98)]!;
  const k = hi > lo ? 1 / (hi - lo) : 1;
  for (let i = 0; i < d.length; i++) d[i] = (d[i]! - lo) * k;
  return { w, h, d, floor: coverage(floor, w, h), walls: coverage(walls, w, h) };
}

/** Least-squares plane through cells; null when degenerate. */
function fitPlane(g: Grid, ids: ArrayLike<number>): Plane | null {
  let suu = 0,
    suv = 0,
    su = 0,
    svv = 0,
    sv = 0,
    n = 0,
    sud = 0,
    svd = 0,
    sd = 0;
  for (let k = 0; k < ids.length; k++) {
    const i = ids[k]!;
    const u = U(g, i),
      v = V(g, i),
      d = g.d[i]!;
    suu += u * u;
    suv += u * v;
    su += u;
    svv += v * v;
    sv += v;
    n++;
    sud += u * d;
    svd += v * d;
    sd += d;
  }
  // Solve [suu suv su; suv svv sv; su sv n]·[a b c] = [sud svd sd] by Cramer's rule.
  const det3 = (m: number[]) =>
    m[0]! * (m[4]! * m[8]! - m[5]! * m[7]!) -
    m[1]! * (m[3]! * m[8]! - m[5]! * m[6]!) +
    m[2]! * (m[3]! * m[7]! - m[4]! * m[6]!);
  const M = [suu, suv, su, suv, svv, sv, su, sv, n];
  const D = det3(M);
  if (!(Math.abs(D) > 1e-12)) return null;
  const r = [sud, svd, sd];
  const col = (c: number) => M.map((x, j) => (j % 3 === c ? r[Math.floor(j / 3)]! : x));
  return { a: det3(col(0)) / D, b: det3(col(1)) / D, c: det3(col(2)) / D };
}

/** Deterministic pseudo-random numbers, so a photo always gives the same layout. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

/**
 * RANSAC for one plane among `pool` cells: three cells near one another (a surface is local), the plane with the
 * most inliers on a sample, refined by least squares. Returns the largest connected group of its inliers.
 */
function findPlane(g: Grid, pool: Uint8Array, rand: () => number): { plane: Plane; cells: number[] } | null {
  const ids: number[] = [];
  for (let i = 0; i < pool.length; i++) if (pool[i]) ids.push(i);
  if (ids.length < 30) return null;
  const sample =
    ids.length > 1500 ? Array.from({ length: 1500 }, () => ids[Math.floor(rand() * ids.length)]!) : ids;
  const near = (i: number) => {
    const x = (i % g.w) + Math.round((rand() - 0.5) * 16);
    const y = Math.floor(i / g.w) + Math.round((rand() - 0.5) * 16);
    const j = y * g.w + x;
    return x >= 0 && x < g.w && y >= 0 && y < g.h && pool[j] ? j : -1;
  };
  let best: Plane | null = null;
  let bestN = 0;
  for (let it = 0; it < 400; it++) {
    const s0 = ids[Math.floor(rand() * ids.length)]!;
    const s1 = near(s0),
      s2 = near(s0);
    if (s1 < 0 || s2 < 0 || s1 === s2 || s1 === s0 || s2 === s0) continue;
    const p = fitPlane(g, [s0, s1, s2]);
    if (!p) continue;
    let n = 0;
    for (const i of sample) if (Math.abs(g.d[i]! - at(p, U(g, i), V(g, i))) < TAU) n++;
    if (n > bestN) {
      bestN = n;
      best = p;
    }
  }
  if (!best) return null;
  let plane = best;
  const inliers = () => ids.filter((i) => Math.abs(g.d[i]! - at(plane, U(g, i), V(g, i))) < TAU);
  for (let r = 0; r < 3; r++) plane = fitPlane(g, inliers()) ?? plane;
  // Largest 4-connected group of inliers.
  const isIn = new Uint8Array(pool.length);
  for (const i of inliers()) isIn[i] = 1;
  const seen = new Uint8Array(pool.length);
  let cells: number[] = [];
  for (let i = 0; i < pool.length; i++) {
    if (!isIn[i] || seen[i]) continue;
    const group: number[] = [];
    const stack = [i];
    seen[i] = 1;
    while (stack.length) {
      const j = stack.pop()!;
      group.push(j);
      const x = j % g.w,
        y = Math.floor(j / g.w);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const xx = x + dx,
          yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= g.w || yy >= g.h) continue;
        const q = yy * g.w + xx;
        if (isIn[q] && !seen[q]) {
          seen[q] = 1;
          stack.push(q);
        }
      }
    }
    if (group.length > cells.length) cells = group;
  }
  return { plane: fitPlane(g, cells) ?? plane, cells };
}

/** The highest cell (v) of a surface in the columns around its centre. */
function topNear(g: Grid, cells: number[]): number {
  const cu = cells.reduce((s, i) => s + (i % g.w), 0) / cells.length;
  let top = 1;
  for (const i of cells) if (Math.abs((i % g.w) - cu) <= 3) top = Math.min(top, V(g, i));
  return top;
}

/** The image line where two planes are equal, as a·x + b·y + c = 0 in photo pixels. */
function meetLine(p: Plane, q: Plane, width: number, height: number): [number, number, number] {
  return [(p.a - q.a) / width, (p.b - q.b) / height, p.c - q.c];
}

/** Where two pixel lines (a·x + b·y + c = 0) cross; null when parallel. */
function cross(l: [number, number, number], m: [number, number, number]): Pt | null {
  const d = l[0] * m[1] - l[1] * m[0];
  if (Math.abs(d) < 1e-12) return null;
  return [(l[1] * m[2] - l[2] * m[1]) / d, (l[2] * m[0] - l[0] * m[2]) / d];
}

/** Keeps the side of line `l` that contains `p`. */
function keepSide(poly: Pt[], l: [number, number, number], p: Pt): Pt[] {
  const s = Math.sign(l[0] * p[0] + l[1] * p[1] + l[2]) || 1;
  return clipHalfPlane(poly, l[0] * s, l[1] * s, l[2] * s);
}

interface Candidate {
  plane: Plane;
  cells: number[];
  /** Centre of its cells (photo fractions) and the 90th percentile of their v (how far down it reaches). */
  cu: number;
  cv: number;
  bottom: number;
  /** Highest cell (v) in the columns around the centre: where the surface's own visible area ends at the top. */
  top: number;
}

/**
 * Fits the room. `floor` is the detected floor mask (required); `walls` the detected walls mask (may include the
 * ceiling; may miss narrow walls, so the upper part of the photo is searched too). Null when the floor gives no
 * usable plane or no wall is found.
 */
export function fitRoomLayout(
  depth: DepthMap,
  floor: BinaryMask,
  walls: BinaryMask | undefined,
  width: number,
  height: number,
): RoomLayout | null {
  const g = makeGrid(depth, floor, walls, width / height);
  const N = g.w * g.h;
  const rand = rng(20261213);

  // Floor: only cells the floor mask covers well.
  const floorPool = new Uint8Array(N);
  let floorCells = 0;
  for (let i = 0; i < N; i++)
    if (g.floor[i]! > 0.8) {
      floorPool[i] = 1;
      floorCells++;
    }
  if (floorCells < N * 0.03) return null;
  const f = findPlane(g, floorPool, rand);
  // The floor comes nearer towards the bottom of the photo, and the fit must explain most of it.
  if (!f || f.plane.b <= 0.2 || f.cells.length < floorCells * 0.5) return null;
  const fb = f.plane.b;

  // Walls and ceiling: cells off the floor, inside the walls mask or in the upper part of the photo (furniture
  // rarely reaches there; narrow walls near the camera are often missed by the mask).
  const pool = new Uint8Array(N);
  for (let i = 0; i < N; i++) if (g.floor[i]! < 0.2 && (g.walls[i]! > 0.5 || V(g, i) < 0.4)) pool[i] = 1;
  const found: Candidate[] = [];
  for (let k = 0; k < 7; k++) {
    const r = findPlane(g, pool, rand);
    if (!r) break;
    for (const i of r.cells) pool[i] = 0;
    if (r.cells.length < N * MIN_SHARE) {
      if (r.cells.length < 10) break;
      continue;
    }
    const vs = r.cells.map((i) => V(g, i)).sort((a, b) => a - b);
    found.push({
      plane: r.plane,
      cells: r.cells,
      cu: r.cells.reduce((s, i) => s + U(g, i), 0) / r.cells.length,
      cv: r.cells.reduce((s, i) => s + V(g, i), 0) / r.cells.length,
      bottom: vs[Math.floor(vs.length * 0.9)]!,
      top: topNear(g, r.cells),
    });
  }

  const ceilingC = found
    .filter((c) => c.plane.b < -WALL_TILT * fb && c.cv < 0.5)
    .sort((a, b) => b.cells.length - a.cells.length)[0];
  const ceiling = ceilingC?.plane ?? null;

  // Walls: upright planes above their own foot line. A smaller upright face parallel to a larger one behind it is a
  // beam, a shelf or a cupboard front, not a wall.
  const footOf = (p: Plane) => meetLine(p, f.plane, width, height);
  const upright = found.filter((c) => Math.abs(c.plane.b) < WALL_TILT * fb);
  const inFront = (c: Candidate) =>
    upright.some(
      (o) =>
        o !== c &&
        o.cells.length > c.cells.length &&
        Math.abs(o.plane.a - c.plane.a) < 0.25 * Math.max(Math.abs(o.plane.a), Math.abs(c.plane.a), 0.2) &&
        at(o.plane, c.cu, c.cv) < at(c.plane, c.cu, c.cv) - TAU * 2,
    );
  const walls0 = upright
    .filter((c) => !inFront(c))
    .map((c) => {
      const l = footOf(c.plane);
      if (Math.abs(l[1]) < 1e-9) return null;
      const footV = -(l[0] * c.cu * width + l[2]) / l[1] / height;
      // y = a·x + b in pixels.
      const line: Line = { a: -l[0] / l[1], b: -l[2] / l[1], x0: 0, x1: width };
      return { ...c, footV, line };
    })
    .filter((c): c is NonNullable<typeof c> => !!c && c.footV > c.bottom - 0.03);

  // Sides from the foot line's slope (photo y grows downwards): left walls fall to the left, right walls to the
  // right, the back wall runs across. One wall per side: the largest.
  const pick = (ok: (c: (typeof walls0)[number]) => boolean) =>
    walls0.filter(ok).sort((a, b) => b.cells.length - a.cells.length)[0];
  const back = pick((c) => Math.abs(c.line.a) < 0.35);
  const left = pick((c) => c.line.a < -0.35 && (!back || c.cu < back.cu));
  const right = pick((c) => c.line.a > 0.35 && (!back || c.cu > back.cu));
  const chosen = (
    [
      ['left', left],
      ['back', back],
      ['right', right],
    ] as const
  ).filter((e): e is [WallSide, NonNullable<typeof back>] => !!e[1]);
  if (!chosen.length) return null;

  const rect: Pt[] = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ];
  const out: LayoutWall[] = [];
  const footLines: Line[] = [];
  chosen.forEach(([side, c], i) => {
    const centre: Pt = [c.cu * width, c.cv * height];
    const foot = footOf(c.plane);
    let poly = keepSide(rect, foot, centre);
    let x0 = 0,
      x1 = width;
    for (const j of [i - 1, i + 1]) {
      const n = chosen[j];
      if (!n) continue;
      const corner = meetLine(c.plane, n[1].plane, width, height);
      poly = keepSide(poly, corner, centre);
      // The corner on the floor bounds the foot line.
      const p = cross(corner, foot);
      if (p) {
        if (j < i) x0 = p[0];
        else x1 = p[0];
      }
    }
    if (ceiling) {
      const top = meetLine(c.plane, ceiling, width, height);
      // Where the wall's own area stops well below the ceiling line (a beam or bulkhead in front), the top follows
      // the ceiling line's direction through that point instead.
      const lineV = Math.abs(top[1]) > 1e-9 ? -(top[0] * c.cu * width + top[2]) / top[1] / height : -1;
      if (c.top - lineV > 0.04) top[2] = -(top[0] * c.cu * width + top[1] * c.top * height);
      poly = keepSide(poly, top, centre);
    }
    poly = dedupe(clipRect(poly, width, height));
    if (poly.length < 3) return;
    const yAt = (x: number) => c.line.a * x + c.line.b;
    // Foot points inside the photo's width (a steep side line may leave through the bottom edge first; any two
    // points on the line will do for the wall's plane).
    const xa = Math.max(0, Math.min(width, x0));
    const xb = Math.max(0, Math.min(width, x1));
    if (Math.abs(xb - xa) < 1) return;
    const a: Pt = [xa, yAt(xa)];
    const b: Pt = [xb, yAt(xb)];
    out.push({ side, plane: c.plane, foot: [a, b], outline: poly, topFromCeiling: !!ceiling });
    footLines.push({ ...c.line, x0: a[0], x1: b[0] });
  });
  if (!out.length) return null;
  return { floor: f.plane, walls: out, ceiling, footLines };
}
