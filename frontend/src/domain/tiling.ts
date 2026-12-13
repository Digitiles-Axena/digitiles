/**
 * Tile layout maths shared by every visualizer mode (3D room, 2D view, and later photo and AR modes).
 *
 * This is the reference implementation: the GLSL in `components/visualizer/engine/tile-shader.ts` mirrors it
 * line by line, and the unit tests check this one. Change both together.
 *
 * Coordinates: a surface has (u, v) in millimetres, u to the right and v up as seen from inside the room.
 * The layout maps (u, v) into "pattern space" (rotation + offset), finds the tile there, and returns where in the
 * tile the point is, which face image it shows and how that image is turned.
 *
 * Tiles are centred in their pitch cell (tile + grout), so the grout is split evenly around every tile and the signed
 * distance to the tile edge is continuous across neighbouring cells (−grout/2 on every cell border).
 */
import type { LayingPattern } from './calculator';

export const TILE_PATTERNS = ['straight', 'brick-half', 'brick-third', 'diagonal', 'herringbone'] as const;
export type TilePattern = (typeof TILE_PATTERNS)[number];

export const PATTERN_CODE: Record<TilePattern, number> = {
  straight: 0,
  'brick-half': 1,
  'brick-third': 2,
  diagonal: 3,
  herringbone: 4,
};

export const MAX_GROUT_MM = 10;

export interface TileLayout {
  /** Tile size as sold, in mm (either order). */
  widthMm: number;
  lengthMm: number;
  groutMm: number;
  pattern: TilePattern;
  /** 0: the long side runs along u (horizontal); 90: along v. */
  orientation: 0 | 90;
  /** Pattern origin shift in mm. */
  offsetU: number;
  offsetV: number;
  /** Number of face images (random faces of the same design); at least 1. */
  faceCount: number;
  /** Random quarter turns for square tiles, half turns for rectangles. */
  randomRotation: boolean;
}

export interface TileHit {
  /** Tile id in pattern space: column, row and kind (herringbone: 0 horizontal, 1 vertical). */
  id: [number, number, number];
  /** Position inside the tile, 0..1 along its long and short side, after random turns. */
  along: number;
  across: number;
  /** Signed distance to the tile edge in mm: positive inside the tile, negative in the grout. */
  edgeMm: number;
  face: number;
  /** Random turn applied, in quarter turns (0..3). */
  turns: number;
}

export const shortSide = (l: Pick<TileLayout, 'widthMm' | 'lengthMm'>) => Math.min(l.widthMm, l.lengthMm);
export const longSide = (l: Pick<TileLayout, 'widthMm' | 'lengthMm'>) => Math.max(l.widthMm, l.lengthMm);
export const isSquare = (l: Pick<TileLayout, 'widthMm' | 'lengthMm'>) => l.widthMm === l.lengthMm;

/** Patterns that suit a tile size. Herringbone needs a plank (long side at least twice the short side). */
export function patternsFor(widthMm: number, lengthMm: number): TilePattern[] {
  const plank = longSide({ widthMm, lengthMm }) >= 2 * shortSide({ widthMm, lengthMm });
  return TILE_PATTERNS.filter((p) => p !== 'herringbone' || plank);
}

/** Wastage class used by the quantity calculator for a pattern. */
export function wastageClass(p: TilePattern): LayingPattern {
  if (p === 'brick-half' || p === 'brick-third') return 'offset';
  if (p === 'diagonal') return 'diagonal';
  if (p === 'herringbone') return 'herringbone';
  return 'straight';
}

/** Rotation of pattern space against the surface, in degrees. */
export function patternAngle(pattern: TilePattern, orientation: 0 | 90): number {
  if (pattern === 'diagonal') return orientation + 45;
  // The herringbone lattice below runs its zigzag along (1, 1); −45° turns it to run along u (or v at 90°).
  if (pattern === 'herringbone') return orientation - 45;
  return orientation;
}

/** 32-bit integer hash (lowbias32). Mirrors the GLSL `tileHash`. */
export function hash32(x: number): number {
  x = x >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b) >>> 0;
  x ^= x >>> 16;
  return x >>> 0;
}

export function tileHash(i: number, j: number, k: number, salt: number): number {
  const a = Math.imul(i >>> 0, 73856093) >>> 0;
  const b = Math.imul(j >>> 0, 19349663) >>> 0;
  const c = Math.imul(k >>> 0, 83492791) >>> 0;
  return hash32((a ^ b ^ c ^ salt) >>> 0);
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Surface (u, v) in mm to pattern space. */
export function toPatternSpace(layout: TileLayout, u: number, v: number): [number, number] {
  const a = (-patternAngle(layout.pattern, layout.orientation) * Math.PI) / 180;
  const x = u - layout.offsetU;
  const y = v - layout.offsetV;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
}

interface Cell {
  id: [number, number, number];
  /** Lower-left corner of the pitch cell and its size (tile + grout) in pattern space. */
  x0: number;
  y0: number;
  w: number;
  h: number;
  /** True when the tile's long side runs along pattern y (herringbone vertical tiles). */
  vertical: boolean;
}

/** Finds the pitch cell that contains a pattern-space point. */
export function cellAt(layout: TileLayout, x: number, y: number): Cell {
  const g = Math.max(0, layout.groutMm);
  const L = longSide(layout) + g;
  const S = shortSide(layout) + g;

  if (layout.pattern !== 'herringbone') {
    const j = Math.floor(y / S);
    const n = layout.pattern === 'brick-half' ? 2 : layout.pattern === 'brick-third' ? 3 : 1;
    const shift = (mod(j, n) / n) * L;
    const i = Math.floor((x - shift) / L);
    return { id: [i, j, 0], x0: i * L + shift, y0: j * S, w: L, h: S, vertical: false };
  }

  // Herringbone of S × L pitch rectangles. Lattice vectors t1 = (S, S), t2 = (L, −L).
  // Cell (s, r) holds a horizontal tile at s·t1 + r·t2 and a vertical one at that point + (L, S − L).
  // Solving the containment inequalities gives at most two candidate rows r per tile kind, and for each row
  // exactly one s, so four checks find the tile (a neighbourhood search misses long planks).
  const d = x - y;
  const rh = Math.floor((d + S) / (2 * L));
  for (const r of [rh, rh - 1]) {
    const s = Math.floor((y + r * L) / S);
    const hx = s * S + r * L;
    const hy = s * S - r * L;
    if (x >= hx && x < hx + L && y >= hy && y < hy + S)
      return { id: [s, r, 0], x0: hx, y0: hy, w: L, h: S, vertical: false };
  }
  const rv = Math.floor((d - L + S) / (2 * L));
  for (const r of [rv, rv - 1]) {
    const s = Math.floor((x - r * L - L) / S);
    const vx = s * S + r * L + L;
    const vy = s * S - r * L + S - L;
    if (x >= vx && x < vx + S && y >= vy && y < vy + L)
      return { id: [s, r, 1], x0: vx, y0: vy, w: S, h: L, vertical: true };
  }
  // Only reachable through floating-point rounding exactly on a tile border: an empty cell (drawn as grout).
  return { id: [0, 0, 0], x0: x, y0: y, w: 0, h: 0, vertical: false };
}

/** Everything the renderer needs for one surface point. */
export function tileAt(layout: TileLayout, u: number, v: number): TileHit {
  const g = Math.max(0, layout.groutMm);
  const [x, y] = toPatternSpace(layout, u, v);
  const c = cellAt(layout, x, y);
  const lx = x - c.x0 - g / 2;
  const ly = y - c.y0 - g / 2;
  const tw = Math.max(c.w - g, 1e-3);
  const th = Math.max(c.h - g, 1e-3);
  const edgeMm = Math.min(lx, tw - lx, ly, th - ly);

  // Long axis along +x (horizontal tile) or +y (vertical tile = horizontal tile turned 90° anticlockwise).
  let along = c.vertical ? ly / th : lx / tw;
  let across = c.vertical ? 1 - lx / tw : ly / th;

  const [i, j, k] = c.id;
  const faces = Math.max(1, Math.floor(layout.faceCount));
  const face = tileHash(i, j, k, 0x9e3779b9) % faces;
  let turns = 0;
  if (layout.randomRotation) {
    const h = tileHash(i, j, k, 0x85ebca6b);
    turns = isSquare(layout) ? h % 4 : (h % 2) * 2;
  }
  // Turns rotate the image about the tile centre (never mirror it).
  for (let t = 0; t < turns; t++) [along, across] = [across, 1 - along];

  return { id: c.id, along, across, edgeMm, face, turns };
}

/**
 * Texture coordinates (0..1, y down as in the image file) for a hit, given which way the face image is stored.
 * `imageLongIsX`: the image is landscape, so its long side is the image x axis (square images: either).
 */
export function faceUv(hit: Pick<TileHit, 'along' | 'across'>, imageLongIsX: boolean): [number, number] {
  // Landscape: tile long → image right, tile short → image up.
  // Portrait: tile long → image up, tile short → image left. Both are rotations, so the image is never mirrored.
  return imageLongIsX ? [hit.along, 1 - hit.across] : [1 - hit.across, 1 - hit.along];
}
