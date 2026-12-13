/**
 * Photo mode scene: the customer's marks on a room photo (floor rectangle, scale, wall lines and outlines) turned
 * into tiled surfaces with true sizes. Pure maths on top of `pose.ts`; the renderer and the editor share it.
 *
 * Surfaces use the 3D room's ids so the same tile designs and quantities apply: the floor, and the back (wall-0),
 * right (wall-1) and left (wall-3) walls as seen in the photo.
 */
import type { Pt } from './homography';
import type { BinaryMask, PromptPoint, SurfaceKind } from './masks';
import { area, clipHalfPlane, dedupe, isSimplePolygon, pointInPolygon } from './polygon';
import type { RoomLayout, WallSide } from './room-layout';
import {
  DEFAULT_FOCAL35,
  estimateFocal35,
  FLOOR_FRAME,
  LENS_PRESETS,
  clipToPlane,
  edgeLength,
  focalPx,
  orderQuad,
  outlineOnSurface,
  projectSurfacePolygon,
  scalePose,
  solveFloorPose,
  surfaceUv,
  wallFrame,
  type FloorEdge,
  type Pose,
  type SurfaceFrame,
  type WallBase,
} from './pose';

export const PHOTO_SURFACES = ['floor', 'wall-0', 'wall-1', 'wall-3'] as const;
export type PhotoSurfaceId = (typeof PHOTO_SURFACES)[number];
export type PhotoWallId = Exclude<PhotoSurfaceId, 'floor'>;
export const PHOTO_WALLS: readonly PhotoWallId[] = ['wall-0', 'wall-1', 'wall-3'];

export const LENSES = ['exif', 'auto', 'ultrawide', 'main', 'zoom'] as const;
export type Lens = (typeof LENSES)[number];

/** Outlines further away than this (metres along the camera axis) are cut off near the horizon. */
export const MAX_DEPTH_M = 40;
export const DEFAULT_WALL_HEIGHT_MM = 2700;
/** Scale lengths the customer can enter (mm). */
export const SCALE_LIMITS = { minMm: 200, maxMm: 20000 } as const;

export interface PhotoSetup {
  width: number;
  height: number;
  /** From the photo's EXIF data, when present. */
  focal35: number | null;
  lens: Lens;
  /** Four floor corners in photo pixels, forming a real rectangle. */
  quad: Pt[];
  /** One known length on the rectangle; required before tiles are shown. */
  scale: { edge: FloorEdge; mm: number } | null;
  /** Wall foot lines, when moved from the rectangle's edges. */
  bases: Partial<Record<PhotoWallId, WallBase>>;
  /** Surface outlines in photo pixels, when edited (otherwise the default outline is used). */
  outlines: Partial<Record<PhotoSurfaceId, Pt[]>>;
  /** Detected areas (any size; scaled to the photo): one floor mask, one mask for all walls. */
  masks: Partial<Record<SurfaceKind, BinaryMask>>;
  /** The points that produced each mask, so taps can refine it. */
  prompts: Partial<Record<SurfaceKind, PromptPoint[]>>;
}

export const kindOf = (id: PhotoSurfaceId): SurfaceKind => (id === 'floor' ? 'floor' : 'walls');

/** The lens used for the camera solve: EXIF, estimated from the corners, or a phone lens the customer picked. */
export function lensFocal35(
  setup: Pick<PhotoSetup, 'lens' | 'focal35' | 'quad' | 'width' | 'height'>,
): number {
  if (setup.lens === 'exif') return setup.focal35 ?? DEFAULT_FOCAL35;
  if (setup.lens === 'auto') return autoFocal35(setup) ?? DEFAULT_FOCAL35;
  return LENS_PRESETS[setup.lens];
}

/** The lens estimated from the corners, or null when this view cannot tell (the main camera is then assumed). */
export function autoFocal35(setup: Pick<PhotoSetup, 'quad' | 'width' | 'height'>): number | null {
  return estimateFocal35(setup.quad, setup.width, setup.height).focal35;
}

/** A starting floor rectangle: a trapezoid in the lower part of the photo, as a floor usually appears. */
export function startQuad(w: number, h: number): Pt[] {
  return [
    [w * 0.27, h * 0.56],
    [w * 0.73, h * 0.56],
    [w * 0.9, h * 0.9],
    [w * 0.1, h * 0.9],
  ];
}

export function newSetup(w: number, h: number, focal35: number | null): PhotoSetup {
  return {
    width: w,
    height: h,
    focal35,
    lens: focal35 ? 'exif' : 'auto',
    quad: startQuad(w, h),
    scale: null,
    bases: {},
    outlines: {},
    masks: {},
    prompts: {},
  };
}

/** Camera pose from the marks: in metres once a scale is set, otherwise with the first edge as 1 unit. */
export function solveSetup(setup: PhotoSetup): Pose | null {
  const K = {
    f: focalPx(setup.width, setup.height, lensFocal35(setup)),
    width: setup.width,
    height: setup.height,
  };
  const pose = solveFloorPose(setup.quad, K);
  if (!pose) return null;
  if (!setup.scale) return pose;
  return scalePose(pose, setup.scale.mm / 1000 / edgeLength(pose, setup.scale.edge));
}

/** The marked rectangle's edges in photo pixels, in screen-clockwise order: back, right, front, left. */
export function quadEdges(quad: readonly Pt[]): Record<FloorEdge, [Pt, Pt]> {
  const q = orderQuad(quad);
  return { back: [q[0]!, q[1]!], right: [q[1]!, q[2]!], front: [q[2]!, q[3]!], left: [q[3]!, q[0]!] };
}

const WALL_EDGE: Record<PhotoWallId, FloorEdge> = { 'wall-0': 'back', 'wall-1': 'right', 'wall-3': 'left' };

export function wallBase(setup: PhotoSetup, id: PhotoWallId): WallBase {
  const own = setup.bases[id];
  if (own) return own;
  const [p1, p2] = quadEdges(setup.quad)[WALL_EDGE[id]];
  return { p1, p2 };
}

const SIDE_WALL: Record<WallSide, PhotoWallId> = { back: 'wall-0', right: 'wall-1', left: 'wall-3' };

/**
 * The setup with a room layout from depth: the floor rectangle (when one was built from the wall lines), each found
 * wall's foot line, and its outline when the ceiling bounds it (otherwise the default wall height applies). Walls the
 * floor rectangle's camera cannot place are left as they were. Returns the walls applied.
 */
export function applyRoomLayout(
  setup: PhotoSetup,
  layout: RoomLayout,
  quad: Pt[] | null,
): { setup: PhotoSetup; walls: PhotoWallId[] } {
  const next: PhotoSetup = {
    ...setup,
    quad: quad ?? setup.quad,
    bases: { ...setup.bases },
    outlines: { ...setup.outlines },
  };
  const pose = solveSetup(next);
  const walls: PhotoWallId[] = [];
  for (const w of layout.walls) {
    const id = SIDE_WALL[w.side];
    const base: WallBase = { p1: w.foot[0], p2: w.foot[1] };
    if (!pose || !wallFrame(pose, base)) continue;
    next.bases[id] = base;
    if (w.topFromCeiling) next.outlines[id] = w.outline;
    else delete next.outlines[id];
    walls.push(id);
  }
  return { setup: next, walls };
}

export function frameOf(setup: PhotoSetup, pose: Pose, id: PhotoSurfaceId): SurfaceFrame | null {
  return id === 'floor' ? FLOOR_FRAME : wallFrame(pose, wallBase(setup, id));
}

/**
 * Starting outline for a surface, in photo pixels: the floor rectangle stretched towards the camera, or a wall of
 * the given height on its foot line, stretched towards the camera at the end nearer to it.
 */
export function defaultOutline(
  setup: PhotoSetup,
  pose: Pose,
  id: PhotoSurfaceId,
  wallHeightMm = DEFAULT_WALL_HEIGHT_MM,
): Pt[] {
  const frame = frameOf(setup, pose, id);
  if (!frame) return [];
  let uv: Pt[];
  if (id === 'floor') {
    let x0 = 0;
    let x1 = pose.a;
    let z0 = 0;
    let z1 = pose.b;
    const [cx, , cz] = pose.C;
    if (cx < x0) x0 = cx - 1;
    if (cx > x1) x1 = cx + 1;
    if (cz < z0) z0 = cz - 1;
    if (cz > z1) z1 = cz + 1;
    uv = [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ].map(([x, z]) => [x! * 1000, -z! * 1000] as Pt);
  } else {
    const base = wallBase(setup, id);
    const ends = outlineOnSurface(pose, frame, [base.p1, base.p2]);
    if (!ends) return [];
    let u0 = Math.min(ends[0]![0], ends[1]![0]);
    let u1 = Math.max(ends[0]![0], ends[1]![0]);
    const uc = surfaceUv(frame, pose.C)[0];
    if (uc < u0) u0 = uc - 1000;
    if (uc > u1) u1 = uc + 1000;
    uv = [
      [u0, 0],
      [u1, 0],
      [u1, wallHeightMm],
      [u0, wallHeightMm],
    ];
  }
  const img = projectSurfacePolygon(pose, frame, uv);
  return dedupe(clipToPlane(pose, img, frame.plane, MAX_DEPTH_M));
}

export function outlineOf(setup: PhotoSetup, pose: Pose, id: PhotoSurfaceId, wallHeightMm?: number): Pt[] {
  const own = setup.outlines[id];
  if (own) return own;
  // With a detected floor the mask does the cutting, so the outline only needs to cover the whole photo.
  if (id === 'floor' && setup.masks.floor) {
    return dedupe(
      clipToPlane(
        pose,
        [
          [0, 0],
          [setup.width, 0],
          [setup.width, setup.height],
          [0, setup.height],
        ],
        FLOOR_FRAME.plane,
        MAX_DEPTH_M,
      ),
    );
  }
  return defaultOutline(setup, pose, id, wallHeightMm);
}

export interface SceneSurface {
  id: PhotoSurfaceId;
  frame: SurfaceFrame;
  /** Outline in photo pixels, as drawn (used for the light level). */
  outline: Pt[];
  /** Tiled polygon in surface millimetres: the outline on the surface, below the horizon, under the tiled height. */
  uv: Pt[];
  areaM2: number;
  /** Detected area that further limits the tiles (photo-sized fractions), when there is one. */
  mask: BinaryMask | null;
}

/**
 * Area (m²) of the masked part of a surface: the photo is cut into small cells; each cell inside the outline is
 * mapped onto the surface and counted by the share of its pixels in the mask. Walls count only cells between the
 * floor line and the tiled height.
 */
export function maskedAreaM2(
  pose: Pose,
  frame: SurfaceFrame,
  outline: readonly Pt[],
  mask: BinaryMask,
  wall: boolean,
  tiledHeightMm: number | null,
  cells = 160,
): number {
  const { width: W, height: H } = pose.K;
  const cols = W >= H ? cells : Math.max(8, Math.round((cells * W) / H));
  const rows = W >= H ? Math.max(8, Math.round((cells * H) / W)) : cells;
  const cw = W / cols;
  const ch = H / rows;
  const sub = 3;
  let mm2 = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let hit = 0;
      for (let sy = 0; sy < sub; sy++) {
        for (let sx = 0; sx < sub; sx++) {
          const fx = (c + (sx + 0.5) / sub) / cols;
          const fy = (r + (sy + 0.5) / sub) / rows;
          const mx = Math.min(mask.width - 1, Math.floor(fx * mask.width));
          const my = Math.min(mask.height - 1, Math.floor(fy * mask.height));
          hit += mask.data[my * mask.width + mx]!;
        }
      }
      if (!hit) continue;
      const centre: Pt = [(c + 0.5) * cw, (r + 0.5) * ch];
      if (!pointInPolygon(centre, outline)) continue;
      const corners = outlineOnSurface(pose, frame, [
        [c * cw, r * ch],
        [(c + 1) * cw, r * ch],
        [(c + 1) * cw, (r + 1) * ch],
        [c * cw, (r + 1) * ch],
      ]);
      if (!corners) continue;
      if (wall) {
        const v = corners.reduce((s, p) => s + p[1], 0) / 4;
        if (v < 0 || (tiledHeightMm !== null && v > tiledHeightMm)) continue;
      }
      mm2 += area(corners) * (hit / (sub * sub));
    }
  }
  return mm2 / 1e6;
}

/**
 * The tiled part of a surface. Walls keep only what is above the floor line and below `tiledHeightMm` (a dado);
 * the rest of the wall stays as in the photo. Null when the outline is unusable (crossing itself, or off the
 * surface).
 */
export function sceneSurface(
  setup: PhotoSetup,
  pose: Pose,
  id: PhotoSurfaceId,
  tiledHeightMm: number | null,
  wallHeightMm?: number,
): SceneSurface | null {
  const frame = frameOf(setup, pose, id);
  if (!frame) return null;
  const outline = outlineOf(setup, pose, id, wallHeightMm);
  if (!isSimplePolygon(outline)) return null;
  const visible = clipToPlane(pose, outline, frame.plane, MAX_DEPTH_M);
  if (visible.length < 3) return null;
  let uv = outlineOnSurface(pose, frame, visible);
  if (!uv) return null;
  if (id !== 'floor') {
    uv = clipHalfPlane(uv, 0, 1, 0);
    if (tiledHeightMm !== null) uv = clipHalfPlane(uv, 0, -1, tiledHeightMm);
  }
  uv = dedupe(uv, 1e-3);
  if (uv.length < 3) return null;
  const mask = setup.masks[kindOf(id)] ?? null;
  const areaM2 = mask
    ? maskedAreaM2(pose, frame, visible, mask, id !== 'floor', tiledHeightMm)
    : area(uv) / 1e6;
  return { id, frame, outline, uv, areaM2, mask };
}
