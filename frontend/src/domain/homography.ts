/**
 * Planar homography helpers (3x3 matrices stored row-major as 9 numbers).
 * Used by the texture crop tool to straighten a tile face photographed at an angle, and later by photo mode.
 */
export type Pt = readonly [number, number];
export type Mat3 = readonly [number, number, number, number, number, number, number, number, number];

/** Solves A x = b for a square system with partial pivoting. Returns null when the system is singular. */
function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r]![col]!) > Math.abs(M[pivot]![col]!)) pivot = r;
    if (Math.abs(M[pivot]![col]!) < 1e-12) return null;
    [M[col], M[pivot]] = [M[pivot]!, M[col]!];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r]![col]! / M[col]![col]!;
      for (let c = col; c <= n; c++) M[r]![c]! -= f * M[col]![c]!;
    }
  }
  return M.map((row, i) => row[n]! / row[i]!);
}

/** Homography H with H * src[i] ~ dst[i] for four point pairs. Null when three points are collinear. */
export function solveHomography(src: readonly Pt[], dst: readonly Pt[]): Mat3 | null {
  if (src.length !== 4 || dst.length !== 4) throw new Error('solveHomography needs exactly 4 point pairs');
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i]!;
    const [u, v] = dst[i]!;
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const h = solve(A, b);
  return h ? ([...h, 1] as unknown as Mat3) : null;
}

export function applyHomography(H: Mat3, [x, y]: Pt): Pt {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** True when the quad (in order) is convex and not degenerate. Self-crossing or folded quads are refused. */
export function isConvexQuad(q: readonly Pt[]): boolean {
  if (q.length !== 4) return false;
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i]!,
      b = q[(i + 1) % 4]!,
      c = q[(i + 2) % 4]!;
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) < 1e-6) return false;
    const s = Math.sign(cross);
    if (sign === 0) sign = s;
    else if (s !== sign) return false;
  }
  return true;
}

/**
 * Output size for straightening quad [TL, TR, BR, BL] into a tile face of widthMm x lengthMm.
 * The face keeps the quad's orientation (its top edge decides landscape or portrait), takes the tile's exact
 * proportions, and keeps roughly the source resolution, capped at `maxShort` px on the short side.
 */
export function faceOutputSize(
  quad: readonly Pt[],
  widthMm: number,
  lengthMm: number,
  { maxShort = 1024, minShort = 64 } = {},
): { width: number; height: number } {
  const [tl, tr, br, bl] = quad as [Pt, Pt, Pt, Pt];
  const horizontal = (dist(tl, tr) + dist(bl, br)) / 2;
  const vertical = (dist(tl, bl) + dist(tr, br)) / 2;
  const longMm = Math.max(widthMm, lengthMm);
  const shortMm = Math.min(widthMm, lengthMm);
  const landscape = horizontal >= vertical;
  const measuredShort = landscape ? vertical : horizontal;
  const short = Math.round(Math.min(maxShort, Math.max(minShort, measuredShort)));
  const long = Math.round((short * longMm) / shortMm);
  return landscape ? { width: long, height: short } : { width: short, height: long };
}
