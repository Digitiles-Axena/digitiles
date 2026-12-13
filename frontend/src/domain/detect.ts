/**
 * Surface detection for photo mode: prompts the segmentation model (in the browser or, as a fallback, on the
 * server) for the floor and the walls, keeps the best masks and suggests floor corners. The model only suggests;
 * the customer confirms the corners and can add or remove areas by tapping.
 */
import { areaCorners, suggestCorners, type CornerSuggestion } from './auto-corners';
import {
  SEED_POINTS,
  cleanMask,
  pickMask,
  type BinaryMask,
  type MaskCandidate,
  type PromptPoint,
  type SurfaceKind,
} from './masks';

/** Runs prompt sets on the photo it was prepared with; one list of candidates per set. */
export interface Segmenter {
  segment(sets: PromptPoint[][]): Promise<MaskCandidate[][]>;
}

export interface Detection {
  masks: Partial<Record<SurfaceKind, BinaryMask>>;
  prompts: Record<SurfaceKind, PromptPoint[]>;
  corners: CornerSuggestion | null;
  /**
   * The floor found may include furniture: the floor seeds, each on its own, fall on two or more separate surfaces
   * (say a bed and a rug) that the floor mask both covers. No corners are suggested then; the customer taps the
   * floor instead (`floorAt`).
   */
  mixed: boolean;
}

/** Corners for a floor mask: from the wall lines when they show, otherwise roughly on open floor. */
const cornersFor = (floor: BinaryMask, width: number, height: number, focalPx: number) =>
  suggestCorners(floor, width, height, focalPx) ?? areaCorners(floor, width, height, focalPx);

/**
 * Finds the floor and walls with the default prompts. `focalPx` is the lens in photo pixels for a photo of
 * `width` × `height` (masks may be smaller; corners come back in photo pixels).
 */
export async function detectSurfaces(
  seg: Segmenter,
  width: number,
  height: number,
  focalPx: number,
): Promise<Detection> {
  const prompts: Record<SurfaceKind, PromptPoint[]> = { floor: SEED_POINTS.floor, walls: SEED_POINTS.walls };
  const seeds = prompts.floor.filter((p) => p[2] === 1);
  // One request: the floor and wall prompts, then each floor seed alone (to see what surface it falls on).
  const [floorC, wallsC, ...singleC] = await seg.segment([
    prompts.floor,
    prompts.walls,
    ...seeds.map((p) => [p]),
  ]);
  const masks: Detection['masks'] = {};
  const floor = pickMask(floorC ?? [], prompts.floor, 'floor');
  const walls = pickMask(wallsC ?? [], prompts.walls, 'walls');
  if (floor) masks.floor = cleanMask(floor.mask);
  if (walls) masks.walls = cleanMask(walls.mask);
  const singles = seeds
    .map((p, i) => pickMask(singleC[i] ?? [], [p], 'floor')?.mask)
    .filter((m): m is BinaryMask => !!m);
  const mixed = !!masks.floor && mixesSurfaces(masks.floor, singles);
  const corners = masks.floor && !mixed ? cornersFor(masks.floor, width, height, focalPx) : null;
  return { masks, prompts, corners, mixed };
}

/**
 * Whether `mask` takes in two or more separate surfaces from `parts` (masks from single points): parts mostly
 * inside the mask (and not specks) that hardly overlap one another. Parts of the same floor found from different
 * points overlap or contain one another, so they count once.
 */
export function mixesSurfaces(mask: BinaryMask, parts: BinaryMask[]): boolean {
  const n = mask.data.length;
  const inside = parts.filter((p) => {
    if (p.width !== mask.width || p.height !== mask.height) return false;
    let size = 0;
    let shared = 0;
    for (let i = 0; i < n; i++) {
      if (!p.data[i]) continue;
      size++;
      if (mask.data[i]) shared++;
    }
    return size >= n * 0.01 && shared >= size * 0.6;
  });
  const separate: BinaryMask[] = [];
  for (const p of inside) {
    const apart = separate.every((q) => {
      let a = 0;
      let b = 0;
      let both = 0;
      for (let i = 0; i < n; i++) {
        a += p.data[i]!;
        b += q.data[i]!;
        both += p.data[i]! & q.data[i]!;
      }
      return both < Math.min(a, b) * 0.2;
    });
    if (apart) separate.push(p);
  }
  return separate.length >= 2;
}

export interface FloorPick {
  mask: BinaryMask;
  prompts: PromptPoint[];
  corners: CornerSuggestion | null;
}

/**
 * The floor from one tap on it (photo fractions): the surface under the tap alone, replacing what the default
 * prompts found (which may have taken in furniture), with corners for it. Null when the model finds no floor-like
 * surface there.
 */
export async function floorAt(
  seg: Segmenter,
  [x, y]: readonly [number, number],
  width: number,
  height: number,
  focalPx: number,
): Promise<FloorPick | null> {
  const prompts: PromptPoint[] = [[x, y, 1]];
  const [cands] = await seg.segment([prompts]);
  const best = pickMask(cands ?? [], prompts, 'floor');
  if (!best) return null;
  const mask = cleanMask(best.mask);
  return { mask, prompts, corners: cornersFor(mask, width, height, focalPx) };
}

/**
 * Re-runs one surface with an extra tapped point (label 1 adds the tapped area, 0 removes it). All earlier points
 * are kept, so the model sees the whole intent. Null when no candidate respects the points.
 */
export async function refineSurface(
  seg: Segmenter,
  kind: SurfaceKind,
  points: PromptPoint[],
): Promise<BinaryMask | null> {
  const [cands] = await seg.segment([points]);
  const best = pickMask(cands ?? [], points, kind);
  return best ? cleanMask(best.mask) : null;
}

/**
 * Adds a tapped point. A tap overrules earlier points of the other kind close to it (seeds included), so removing
 * an area next to a seed works. The model works best with a handful of points, so beyond `max` the oldest taps are
 * dropped; the first `keep` points (the default seeds) stay unless a tap overruled them.
 */
export function addPoint(
  points: PromptPoint[],
  p: PromptPoint,
  keep: number,
  max = 12,
  radius = 0.1,
): PromptPoint[] {
  const overruled = (q: PromptPoint) => q[2] !== p[2] && Math.hypot(q[0] - p[0], q[1] - p[1]) < radius;
  const seeds = points.slice(0, keep).filter((q) => !overruled(q));
  const taps = points.slice(keep).filter((q) => !overruled(q));
  const next = [...seeds, ...taps, p];
  if (next.length <= max) return next;
  return [...seeds, ...next.slice(next.length - (max - seeds.length))];
}
