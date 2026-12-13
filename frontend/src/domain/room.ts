/**
 * Parametric room for the 3D visualizer: a box room with four walls, doors and windows, and per-surface tile designs.
 * All sizes are millimetres. The room spans x ∈ [0, length], z ∈ [0, width] and y ∈ [0, height] (y up).
 *
 * Walls, seen from inside the room (u runs left to right along the wall, v up from the floor):
 *   0 back  (z = 0)      u along +x
 *   1 right (x = length) u along +z
 *   2 front (z = width)  u along −x
 *   3 left  (x = 0)      u along −z
 * The floor's u runs along +x and v towards the back wall (−z).
 */
import { calculate, defaultWastage, MM_PER_FT } from './calculator';
import { MAX_GROUT_MM, TILE_PATTERNS, patternsFor, wastageClass, type TilePattern } from './tiling';

export const ROOM_TYPES = ['bathroom', 'kitchen', 'living', 'bedroom', 'balcony', 'office'] as const;
export type RoomType = (typeof ROOM_TYPES)[number];

export const WALLS = [0, 1, 2, 3] as const;
export type WallIndex = (typeof WALLS)[number];
export const SURFACE_IDS = ['floor', 'wall-0', 'wall-1', 'wall-2', 'wall-3'] as const;
export type SurfaceId = (typeof SURFACE_IDS)[number];
export const wallSurface = (w: WallIndex): SurfaceId => `wall-${w}`;
export const wallOf = (id: SurfaceId): WallIndex | null =>
  id === 'floor' ? null : (Number(id[5]) as WallIndex);

export const LIGHTING = ['daylight', 'evening', 'cool'] as const;
export type Lighting = (typeof LIGHTING)[number];

export const ROOM_LIMITS = { minMm: 900, maxMm: 15000, minHeightMm: 2100, maxHeightMm: 6000 } as const;
/** Openings keep this much wall above them, and windows this much below. */
const EDGE_MM = 50;

export interface Opening {
  id: string;
  kind: 'door' | 'window';
  wall: WallIndex;
  /** Distance from the wall's left end (seen from inside) to the opening's left edge. */
  offsetMm: number;
  widthMm: number;
  heightMm: number;
  /** Height of the bottom edge above the floor; always 0 for doors. */
  sillMm: number;
}

export interface RoomSpec {
  type: RoomType;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  openings: Opening[];
}

export interface SurfaceDesign {
  /** Product shown on this surface; null leaves it painted (walls) or plain (floor). */
  productId: string | null;
  pattern: TilePattern;
  orientation: 0 | 90;
  groutMm: number;
  groutColour: string;
  offsetU: number;
  offsetV: number;
  randomRotation: boolean;
  /** Walls only: tiles up to this height (a dado); null tiles the full height. */
  tiledHeightMm: number | null;
  /** Paint colour for the untiled part of a wall. */
  paint: string;
}

export interface RoomDesign {
  room: RoomSpec;
  surfaces: Record<SurfaceId, SurfaceDesign>;
  lighting: Lighting;
}

export const GROUT_COLOURS = {
  white: '#F4F3EF',
  grey: '#9EA3A9',
  beige: '#CDBFA5',
  black: '#2B2F36',
} as const;
export const PAINT_COLOURS = ['#F2EFE9', '#E4E7EA', '#E9DFD0', '#D8E2DA', '#C9D3DD'] as const;

export const wallLength = (room: Pick<RoomSpec, 'lengthMm' | 'widthMm'>, wall: WallIndex) =>
  wall === 0 || wall === 2 ? room.lengthMm : room.widthMm;

/** Surface width and height in mm (the floor's "height" is the room width). */
export function surfaceSize(room: RoomSpec, id: SurfaceId): { w: number; h: number } {
  const wall = wallOf(id);
  return wall === null
    ? { w: room.lengthMm, h: room.widthMm }
    : { w: wallLength(room, wall), h: room.heightMm };
}

const DEFAULT_SIZES: Record<RoomType, [number, number]> = {
  bathroom: [2400, 1800],
  kitchen: [3000, 2400],
  living: [4800, 3600],
  bedroom: [3600, 3000],
  balcony: [3000, 1500],
  office: [3600, 3000],
};

/** Wall for the starting window: one the room type's fixtures leave free at window height. */
const WINDOW_WALL: Record<RoomType, WallIndex> = {
  bathroom: 0,
  kitchen: 1,
  living: 0,
  bedroom: 1,
  balcony: 0,
  office: 1,
};

/** Starting openings for a room type: one door on the front wall and one window. */
export function defaultOpenings(type: RoomType, lengthMm: number, widthMm: number): Opening[] {
  const door = type === 'bathroom' ? 750 : 900;
  const out: Opening[] = [
    {
      id: 'door-1',
      kind: 'door',
      wall: 2,
      offsetMm: Math.max(100, lengthMm - door - 300),
      widthMm: door,
      heightMm: 2100,
      sillMm: 0,
    },
  ];
  const win = type === 'bathroom' ? { w: 600, h: 600, sill: 1600 } : { w: 1200, h: 1200, sill: 900 };
  const wall = WINDOW_WALL[type];
  const len = wallLength({ lengthMm, widthMm }, wall);
  if (len >= win.w + 200) {
    out.push({
      id: 'window-1',
      kind: 'window',
      wall,
      offsetMm: Math.round((len - win.w) / 2),
      widthMm: win.w,
      heightMm: win.h,
      sillMm: win.sill,
    });
  }
  return out;
}

export function defaultSurface(over: Partial<SurfaceDesign> = {}): SurfaceDesign {
  return {
    productId: null,
    pattern: 'straight',
    orientation: 0,
    groutMm: 2,
    groutColour: GROUT_COLOURS.grey,
    offsetU: 0,
    offsetV: 0,
    randomRotation: true,
    tiledHeightMm: null,
    paint: PAINT_COLOURS[0],
    ...over,
  };
}

/** Rooms where walls are usually tiled, and up to what height (null = full height). */
const WALL_TILING: Partial<Record<RoomType, number | null>> = { bathroom: null, kitchen: 1200 };

export function defaultDesign(
  type: RoomType,
  floorProductId: string | null,
  wallProductId: string | null,
): RoomDesign {
  const [lengthMm, widthMm] = DEFAULT_SIZES[type];
  const room: RoomSpec = {
    type,
    lengthMm,
    widthMm,
    heightMm: 3000,
    openings: defaultOpenings(type, lengthMm, widthMm),
  };
  const tiledWalls = type in WALL_TILING;
  const wall = () =>
    defaultSurface({
      productId: tiledWalls ? wallProductId : null,
      tiledHeightMm: tiledWalls ? (WALL_TILING[type] ?? null) : null,
      groutColour: GROUT_COLOURS.white,
    });
  return {
    room,
    surfaces: {
      floor: defaultSurface({ productId: floorProductId }),
      'wall-0': wall(),
      'wall-1': wall(),
      'wall-2': wall(),
      'wall-3': wall(),
    },
    lighting: 'daylight',
  };
}

/** Problems with an opening, as message keys under `viz3d.errors` (empty when it fits). */
export function openingProblems(room: RoomSpec, o: Opening): string[] {
  const out: string[] = [];
  const len = wallLength(room, o.wall);
  if (o.widthMm < 300 || o.heightMm < 300) out.push('openingTooSmall');
  if (o.offsetMm < 0 || o.offsetMm + o.widthMm > len) out.push('openingOutsideWall');
  if (o.kind === 'window' && o.sillMm < EDGE_MM) out.push('windowTooLow');
  if (o.sillMm + o.heightMm > room.heightMm - EDGE_MM) out.push('openingTooHigh');
  const overlaps = room.openings.some(
    (x) =>
      x.id !== o.id &&
      x.wall === o.wall &&
      x.offsetMm < o.offsetMm + o.widthMm &&
      o.offsetMm < x.offsetMm + x.widthMm &&
      x.sillMm < o.sillMm + o.heightMm &&
      o.sillMm < x.sillMm + x.heightMm,
  );
  if (overlaps) out.push('openingOverlap');
  return out;
}

/** Openings that can be drawn (invalid ones are left out of the geometry and the area maths). */
export const validOpenings = (room: RoomSpec) =>
  room.openings.filter((o) => openingProblems(room, o).length === 0);

/** Clamps a room to sane limits and drops what no longer fits. */
export function clampRoom(room: RoomSpec): RoomSpec {
  const c = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n) || lo));
  return {
    ...room,
    lengthMm: c(room.lengthMm, ROOM_LIMITS.minMm, ROOM_LIMITS.maxMm),
    widthMm: c(room.widthMm, ROOM_LIMITS.minMm, ROOM_LIMITS.maxMm),
    heightMm: c(room.heightMm, ROOM_LIMITS.minHeightMm, ROOM_LIMITS.maxHeightMm),
  };
}

/** Tiled area of a surface in m², after openings and the tiled height. 0 when the surface has no product. */
export function tiledAreaM2(design: RoomDesign, id: SurfaceId): number {
  const s = design.surfaces[id];
  if (!s.productId) return 0;
  const { room } = design;
  const wall = wallOf(id);
  if (wall === null) return (room.lengthMm * room.widthMm) / 1e6;
  const top = Math.min(room.heightMm, s.tiledHeightMm ?? room.heightMm);
  let mm2 = wallLength(room, wall) * top;
  for (const o of validOpenings(room)) {
    if (o.wall !== wall) continue;
    const h = Math.max(0, Math.min(top, o.sillMm + o.heightMm) - o.sillMm);
    mm2 -= o.widthMm * h;
  }
  return Math.max(0, mm2) / 1e6;
}

export const M2_TO_SQFT = (1000 * 1000) / (MM_PER_FT * MM_PER_FT);

export interface QuantityProduct {
  id: string;
  widthMm: number;
  lengthMm: number;
  coveragePerBoxSqft: number;
  /** Price per box in paisa. */
  pricePerBox: number;
}

export interface SurfaceQuantity {
  surface: SurfaceId;
  productId: string;
  areaSqft: number;
  wastagePct: number;
  boxes: number;
  /** Paisa. */
  cost: number;
}

/**
 * Boxes per tiled surface, using the shared calculator: area plus pattern wastage, whole tiles, whole boxes.
 * Pieces per box come from the box coverage and the tile size, as on the calculator page.
 * Photo mode passes its own measured areas.
 */
export function surfaceQuantities(
  design: RoomDesign,
  productOf: (id: string) => QuantityProduct | undefined,
  areaM2: (id: SurfaceId) => number = (id) => tiledAreaM2(design, id),
): SurfaceQuantity[] {
  const out: SurfaceQuantity[] = [];
  for (const id of SURFACE_IDS) {
    const s = design.surfaces[id];
    const p = s.productId ? productOf(s.productId) : undefined;
    const area = (s.productId ? areaM2(id) : 0) * M2_TO_SQFT;
    if (!p || area <= 0 || p.coveragePerBoxSqft <= 0) continue;
    const tileSqft = (p.widthMm / MM_PER_FT) * (p.lengthMm / MM_PER_FT);
    const wastagePct = defaultWastage(wastageClass(s.pattern));
    const r = calculate({
      unit: 'ft',
      length: area,
      width: 1,
      deductions: 0,
      tileWidthMm: p.widthMm,
      tileLengthMm: p.lengthMm,
      piecesPerBox: Math.max(1, Math.round(p.coveragePerBoxSqft / tileSqft)),
      wastagePct,
    });
    out.push({
      surface: id,
      productId: p.id,
      areaSqft: r.netAreaSqft,
      wastagePct,
      boxes: r.boxes,
      cost: r.boxes * p.pricePerBox,
    });
  }
  return out;
}

/** Keeps a surface design valid for a tile size (pattern available, grout in range). */
export function fitSurface(s: SurfaceDesign, widthMm: number, lengthMm: number): SurfaceDesign {
  const allowed = patternsFor(widthMm, lengthMm);
  return {
    ...s,
    pattern: allowed.includes(s.pattern) ? s.pattern : 'straight',
    groutMm: Math.min(MAX_GROUT_MM, Math.max(0, s.groutMm)),
  };
}

export const mmToUnit = (mm: number, unit: 'ft' | 'm') => (unit === 'ft' ? mm / MM_PER_FT : mm / 1000);
export const unitToMm = (n: number, unit: 'ft' | 'm') => (unit === 'ft' ? n * MM_PER_FT : n * 1000);

export const isPattern = (p: string): p is TilePattern => (TILE_PATTERNS as readonly string[]).includes(p);
