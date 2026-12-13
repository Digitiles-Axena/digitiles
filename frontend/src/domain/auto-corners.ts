/**
 * Suggests the four floor corners from a floor mask: the floor's top edge is fitted with up to three straight
 * lines (where the floor meets the walls), the lines' vanishing points follow from the lens, and a rectangle is
 * built on the floor from them. The customer checks and adjusts the result; nothing here is final.
 *
 * - Three lines (left wall, back wall, right wall): the side lines meet at the vanishing point of the room's depth
 *   direction; the back line's vanishing point is the one at right angles to it (given the focal length).
 * - Two lines (a corner of the room): the phone is assumed upright (no roll), so both vanishing points lie on one
 *   horizontal horizon whose height makes the two directions perpendicular.
 * - One line or none: no suggestion from the walls (the view does not pin the floor down); `areaCorners` then
 *   places a rough rectangle on an open part of the floor instead.
 */
import { isConvexQuad, type Pt } from './homography';
import { solveFloorPose } from './pose';
import { topProfile, type BinaryMask } from './masks';

export interface Line {
  /** y = a·x + b, in pixels. */
  a: number;
  b: number;
  /** Pixel x range of the columns it was fitted on. */
  x0: number;
  x1: number;
}

const yAt = (l: Line, x: number) => l.a * x + l.b;

function fitLine(pts: Pt[]): { a: number; b: number } | null {
  const n = pts.length;
  if (n < 2) return null;
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let sxy = 0;
  for (const [x, y] of pts) {
    sx += x;
    sy += y;
    sxx += x * x;
    sxy += x * y;
  }
  const d = n * sxx - sx * sx;
  if (Math.abs(d) < 1e-9) return null;
  const a = (n * sxy - sx * sy) / d;
  return { a, b: (sy - a * sx) / n };
}

/** Line fit with one round of outlier removal; cost is the truncated squared residual. */
function robustFit(pts: Pt[], tau: number): { line: { a: number; b: number }; cost: number } | null {
  let l = fitLine(pts);
  if (!l) return null;
  const inliers = pts.filter(([x, y]) => Math.abs(y - (l!.a * x + l!.b)) < tau * 2);
  if (inliers.length >= Math.max(3, pts.length * 0.5)) l = fitLine(inliers) ?? l;
  let cost = 0;
  for (const [x, y] of pts) cost += Math.min(tau * tau, (y - (l.a * x + l.b)) ** 2);
  return { line: l, cost };
}

/**
 * Best split of the profile into 1–3 straight runs (dynamic programming over column breakpoints), with a
 * penalty per extra run so straight edges are not split.
 */
export function fitJunctions(profile: Pt[], height: number): Line[] {
  const pts = profile.filter(([, y]) => Number.isFinite(y) && y < height * 0.985);
  const n = pts.length;
  const minRun = 5;
  if (n < minRun) return [];
  const tau = height * 0.012;
  const seg = (i: number, j: number) => robustFit(pts.slice(i, j), tau);
  const cache = new Map<number, ReturnType<typeof seg>>();
  const cost = (i: number, j: number) => {
    const k = i * 1000 + j;
    if (!cache.has(k)) cache.set(k, seg(i, j));
    return cache.get(k)!;
  };
  const penalty = n * tau * tau * 0.08;
  let best: { total: number; cuts: number[] } | null = null;
  const consider = (cuts: number[]) => {
    const bounds = [0, ...cuts, n];
    let total = penalty * cuts.length;
    for (let s = 0; s + 1 < bounds.length; s++) {
      if (bounds[s + 1]! - bounds[s]! < minRun) return;
      const r = cost(bounds[s]!, bounds[s + 1]!);
      if (!r) return;
      total += r.cost;
    }
    if (!best || total < best.total) best = { total, cuts };
  };
  consider([]);
  for (let i = minRun; i <= n - minRun; i++) consider([i]);
  for (let i = minRun; i <= n - 2 * minRun; i++)
    for (let j = i + minRun; j <= n - minRun; j++) consider([i, j]);
  const found = best as { total: number; cuts: number[] } | null;
  if (!found) return [];
  const bounds = [0, ...found.cuts, n];
  const lines: Line[] = [];
  for (let s = 0; s + 1 < bounds.length; s++) {
    const part = pts.slice(bounds[s]!, bounds[s + 1]!);
    const r = cost(bounds[s]!, bounds[s + 1]!)!;
    lines.push({ ...r.line, x0: part[0]![0], x1: part[part.length - 1]![0] });
  }
  return lines;
}

function intersect(l1: Line, l2: Line): Pt | null {
  if (Math.abs(l1.a - l2.a) < 1e-9) return null;
  const x = (l2.b - l1.b) / (l1.a - l2.a);
  return [x, yAt(l1, x)];
}

/** Vanishing point of a floor line as a homogeneous image point (w = 0 for a point at infinity). */
type Hom = [number, number, number];

const lineThrough = (p: Hom, q: Hom): Hom => [
  p[1] * q[2] - p[2] * q[1],
  p[2] * q[0] - p[0] * q[2],
  p[0] * q[1] - p[1] * q[0],
];
const meet = (l: Hom, m: Hom): Hom => lineThrough(l, m);
const homLine = (l: Line): Hom => [l.a, -1, l.b];
const toPt = (h: Hom): Pt | null => (Math.abs(h[2]) < 1e-12 ? null : [h[0] / h[2], h[1] / h[2]]);

/**
 * Vanishing point on line `l` of the floor direction perpendicular to the direction with vanishing point `v`:
 * points p with (p − c)·(v − c) + f² = 0 in homogeneous form, met with `l`.
 */
function perpendicularVp(l: Line, v: Hom, c: Pt, f: number): Hom {
  // For homogeneous v = (vx, vy, vw): (x − cx·w)(vx − cx·vw) + (y − cy·w)(vy − cy·vw) + f²·w·vw = 0.
  const dx = v[0] - c[0] * v[2];
  const dy = v[1] - c[1] * v[2];
  const constraint: Hom = [dx, dy, -c[0] * dx - c[1] * dy + f * f * v[2]];
  return meet(homLine(l), constraint);
}

/** Horizon height (pixels) for two floor lines at right angles, assuming no roll; null when impossible. */
function horizonFor(l1: Line, l2: Line, c: Pt, f: number, cornerY: number): number | null {
  const [cx, cy] = c;
  const flat = (l: Line) => Math.abs(l.a) < 1e-3;
  if (flat(l1) && flat(l2)) return null;
  if (flat(l1) || flat(l2)) {
    // One line runs across the view: the other's vanishing point is straight above the image centre.
    const o = flat(l1) ? l2 : l1;
    const h0 = yAt(o, cx);
    return h0 < cornerY ? h0 : null;
  }
  const p = l1.b + l1.a * cx;
  const q = l2.b + l2.a * cx;
  const k = l1.a * l2.a;
  const A = 1 + k;
  const B = -(p + q + 2 * k * cy);
  const C = p * q + k * (cy * cy + f * f);
  const roots: number[] = [];
  if (Math.abs(A) < 1e-12) roots.push(-C / B);
  else {
    const disc = B * B - 4 * A * C;
    if (disc < 0) return null;
    roots.push((-B - Math.sqrt(disc)) / (2 * A), (-B + Math.sqrt(disc)) / (2 * A));
  }
  const ok = roots.filter((h) => Number.isFinite(h) && h < cornerY - 1);
  return ok.length ? Math.max(...ok) : null;
}

/**
 * Three runs only describe left, back and right walls when the back run is the flattest. Otherwise the split came
 * from a step in one wall line (furniture against the wall): the middle run is joined to the neighbour sloping the
 * same way and the pair is fitted again as one line.
 */
function mergeSteps(lines: Line[], profile: Pt[], height: number): Line[] {
  if (lines.length !== 3) return lines;
  const [left, back, right] = lines as [Line, Line, Line];
  if (Math.abs(back.a) < Math.abs(left.a) && Math.abs(back.a) < Math.abs(right.a)) return lines;
  const joinRight = Math.sign(back.a) === Math.sign(right.a);
  const [a, b] = joinRight ? [back, right] : [left, back];
  const pts = profile.filter(([x, y]) => Number.isFinite(y) && y < height * 0.985 && x >= a.x0 && x <= b.x1);
  const fit = robustFit(pts, height * 0.012);
  if (!fit) return lines;
  const merged: Line = { ...fit.line, x0: a.x0, x1: b.x1 };
  return joinRight ? [left, merged] : [merged, right];
}

/** Whether a floor pixel lies within `tol` photo pixels of `p` (a square window, which is close enough). */
function nearFloor(mask: BinaryMask, [x, y]: Pt, width: number, height: number, tol: number): boolean {
  const sx = mask.width / width;
  const sy = mask.height / height;
  const x0 = Math.max(0, Math.floor((x - tol) * sx));
  const x1 = Math.min(mask.width - 1, Math.floor((x + tol) * sx));
  const y0 = Math.max(0, Math.floor((y - tol) * sy));
  const y1 = Math.min(mask.height - 1, Math.floor((y + tol) * sy));
  for (let j = y0; j <= y1; j++)
    for (let i = x0; i <= x1; i++) if (mask.data[j * mask.width + i]) return true;
  return false;
}

export interface CornerSuggestion {
  quad: Pt[];
  /** Which marked edges stand on real wall lines. */
  walls: { back: boolean; left: boolean; right: boolean };
  /**
   * 'walls': built from the lines where the floor meets the walls (usually close). 'area': only placed on an open
   * part of the floor with an assumed camera tilt (a rough start the customer must line up).
   */
  basis: 'walls' | 'area';
}

/**
 * Suggests floor corners (photo pixels, screen-clockwise from the far-left corner) from a floor mask, for a photo
 * of `width` × `height` taken with focal length `f` (pixels). Null when the view gives no reliable suggestion.
 */
export function suggestCorners(
  mask: BinaryMask,
  width: number,
  height: number,
  f: number,
): CornerSuggestion | null {
  const profile: Pt[] = topProfile(mask, 96).map((p) => [p.x * width, p.y * height]);
  const lines = mergeSteps(fitJunctions(profile, height), profile, height);
  return quadFromLines(lines, width, height, f, (p) => nearFloor(mask, p, width, height, height * 0.02));
}

/**
 * A floor rectangle on wall foot lines (left to right: one to three lines, y = a·x + b in photo pixels): the back
 * corners where the lines meet, the near corners part of the way along the side lines. `onFloor` checks corners
 * built from vanishing points (they can otherwise land on furniture); pass `() => true` when the lines are known to
 * lie on the floor plane (from depth), even where furniture hides them. Null when the lines give no rectangle.
 */
export function quadFromLines(
  lines: Line[],
  width: number,
  height: number,
  f: number,
  onFloorAt: (p: Pt) => boolean,
): CornerSuggestion | null {
  const c: Pt = [width / 2, height / 2];
  const inside = (p: Pt | null): p is Pt =>
    !!p && p[0] >= -0.5 && p[0] <= width + 0.5 && p[1] >= -0.5 && p[1] <= height + 0.5;

  /**
   * The quad for a share `t` of the visible lines, its wall flags, and the corners that must stand on the detected
   * floor: those built from vanishing points, which can otherwise land on furniture. (Corners where two lines meet
   * may be hidden behind furniture in the room's corner.)
   */
  let build:
    | ((t: number) => { quad: (Pt | null)[]; walls: CornerSuggestion['walls']; onFloor: (Pt | null)[] })
    | null = null;

  if (lines.length === 3) {
    const [left, back, right] = lines as [Line, Line, Line];
    // Side lines slope down towards the image edges; anything else is not a box room seen from inside.
    if (!(left.a < 0 && right.a > 0)) return null;
    const vDepth = meet(homLine(left), homLine(right));
    const vAcross = perpendicularVp(back, vDepth, c, f);
    const bl = intersect(left, back);
    const br = intersect(back, right);
    if (!bl || !br) return null;
    build = (t) => {
      // Near-left corner part of the way down the visible left line; the near edge runs to the across-VP.
      const xNear = bl[0] - (bl[0] - Math.max(0, left.x0)) * t;
      const nl: Pt = [xNear, yAt(left, xNear)];
      const nr = toPt(meet(lineThrough([nl[0], nl[1], 1], vAcross), homLine(right)));
      return { quad: [bl, br, nr, nl], walls: { back: true, left: true, right: true }, onFloor: [nr] };
    };
  } else if (lines.length === 2) {
    const [l1, l2] = lines as [Line, Line];
    const corner = intersect(l1, l2);
    if (!corner || !(l1.a < 0 && l2.a > 0)) return null;
    const h0 = horizonFor(l1, l2, c, f, corner[1]);
    if (h0 === null) return null;
    const vp = (l: Line): Hom => (Math.abs(l.a) < 1e-3 ? [1, l.a, 0] : [(h0 - l.b) / l.a, h0, 1]);
    const v1 = vp(l1);
    const v2 = vp(l2);
    // The flatter line is the back wall.
    const backIsLeft = Math.abs(l1.a) <= Math.abs(l2.a);
    build = (t) => {
      const xa = corner[0] - (corner[0] - Math.max(0, l1.x0)) * t;
      const xb = corner[0] + (Math.min(width, l2.x1) - corner[0]) * t;
      const a: Pt = [xa, yAt(l1, xa)];
      const b: Pt = [xb, yAt(l2, xb)];
      // Fourth corner: from a towards l2's vanishing point, and from b towards l1's.
      const d = toPt(meet(lineThrough([a[0], a[1], 1], v2), lineThrough([b[0], b[1], 1], v1)));
      return backIsLeft
        ? { quad: [a, corner, b, d], walls: { back: true, right: true, left: false }, onFloor: [d] }
        : { quad: [corner, b, d, a], walls: { back: true, right: false, left: true }, onFloor: [d] };
    };
  }
  if (!build) return null;

  for (let t = 0.8; t > 0.15; t *= 0.8) {
    const { quad, walls, onFloor } = build(t);
    if (!quad.every(inside)) continue;
    if (!onFloor.every((p) => p && onFloorAt(p))) continue;
    const q = quad as Pt[];
    if (!isConvexQuad(q)) continue;
    const pose = solveFloorPose(q, { f, width, height });
    if (!pose || pose.fitError > 0.01) continue;
    return { quad: q, walls, basis: 'walls' };
  }
  return null;
}

/**
 * Typical downward tilt of a phone photographing a room, for the area fallback's horizon. Room photos are taken
 * close to level (walls in view); 15° gave the truest tile proportions on real photos across likely lenses.
 */
const TYPICAL_PITCH = (15 * Math.PI) / 180;

/**
 * Fallback when the floor's edge shows no usable wall lines (furniture all round, or a single wall): the largest
 * rectangle that fits on the detected floor, seen with the phone upright, square to the room and tilted down by a
 * typical amount. Its far and near edges are then level in the photo and its sides run to a vanishing point
 * straight above the photo's centre, so the shape is a symmetric-sided trapezoid. In coordinates (s, y) with
 * x = cx + s·(y − horizon) such a trapezoid is an axis-aligned rectangle, which makes the search a scan over a
 * small grid. Null when no reasonably large patch of floor is open.
 */
export function areaCorners(
  mask: BinaryMask,
  width: number,
  height: number,
  f: number,
): CornerSuggestion | null {
  const tops = topProfile(mask, 96)
    .map((p) => p.y)
    .filter(Number.isFinite);
  if (!tops.length) return null;
  const floorTop = Math.min(...tops) * height;
  const cx = width / 2;
  // The horizon lies above all of the floor.
  const h0 = Math.min(height / 2 - f * Math.tan(TYPICAL_PITCH), floorTop - height * 0.02);
  const y0 = Math.max(floorTop, h0 + height * 0.05);
  const y1 = height * 0.97;
  if (y1 - y0 < height * 0.1) return null;
  const R = 48;
  const S = 96;
  const ys = Array.from({ length: R }, (_, i) => y0 + ((y1 - y0) * (i + 0.5)) / R);
  // Every x in the photo on the highest row: the widest span of s needed.
  const sMax = cx / (ys[0]! - h0);
  const ss = Array.from({ length: S }, (_, j) => -sMax + (2 * sMax * (j + 0.5)) / S);
  const floorAt = (x: number, y: number) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return 0;
    const mx = Math.min(mask.width - 1, Math.floor((x / width) * mask.width));
    const my = Math.min(mask.height - 1, Math.floor((y / height) * mask.height));
    return mask.data[my * mask.width + mx] ? 1 : 0;
  };
  // count[i][j]: floor samples in column j above row i.
  const count = Array.from({ length: R + 1 }, () => new Int32Array(S));
  for (let i = 0; i < R; i++)
    for (let j = 0; j < S; j++)
      count[i + 1]![j] = count[i]![j]! + floorAt(cx + ss[j]! * (ys[i]! - h0), ys[i]!);

  const minRows = Math.ceil(R / 6);
  let best: { area: number; quad: Pt[] } | null = null;
  for (let a = 0; a < R; a++) {
    for (let b = a + minRows - 1; b < R; b++) {
      const rows = b - a + 1;
      // Longest run of columns that are floor in every row of the band.
      let runStart = -1;
      let bestRun: [number, number] | null = null;
      for (let j = 0; j <= S; j++) {
        const full = j < S && count[b + 1]![j]! - count[a]![j]! === rows;
        if (full && runStart < 0) runStart = j;
        if (!full && runStart >= 0) {
          if (!bestRun || j - 1 - runStart > bestRun[1] - bestRun[0]) bestRun = [runStart, j - 1];
          runStart = -1;
        }
      }
      if (!bestRun || bestRun[1] - bestRun[0] < 2) continue;
      const yt = ys[a]!;
      const yb = ys[b]!;
      const sl = ss[bestRun[0]]!;
      const sr = ss[bestRun[1]]!;
      // Image area of the trapezoid.
      const area = ((sr - sl) * ((yb - h0) ** 2 - (yt - h0) ** 2)) / 2;
      if (!best || area > best.area) {
        best = {
          area,
          quad: [
            [cx + sl * (yt - h0), yt],
            [cx + sr * (yt - h0), yt],
            [cx + sr * (yb - h0), yb],
            [cx + sl * (yb - h0), yb],
          ],
        };
      }
    }
  }
  if (!best || best.area < width * height * 0.03) return null;
  if (!isConvexQuad(best.quad) || !solveFloorPose(best.quad, { f, width, height })) return null;
  return { quad: best.quad, walls: { back: false, left: false, right: false }, basis: 'area' };
}
