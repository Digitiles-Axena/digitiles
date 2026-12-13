/**
 * Saved designs: turning the visualizer's working state into the stored design and back, and the conversions built
 * on a design (RFQ prefill, cart lines, comparison). Pure functions; the UI and both API clients share them.
 */
import type { DesignCamera, DesignInput, DesignRoom, DesignSurface } from '@/contracts';
import type { Pt } from './homography';
import { decodeRle, encodeRle, type BinaryMask, type SurfaceKind } from './masks';
import { PHOTO_SURFACES, type PhotoSetup } from './photo-scene';
import {
  M2_TO_SQFT,
  SURFACE_IDS,
  defaultSurface,
  type RoomDesign,
  type SurfaceDesign,
  type SurfaceId,
  type SurfaceQuantity,
} from './room';

/** Designs a customer can compare side by side. */
export const MAX_COMPARE = 3;
export const MAX_TITLE = 80;
/** Rendered images: long side in pixels, JPEG quality. */
export const RENDER_MAX_SIDE = 1600;
export const RENDER_QUALITY = 0.86;

/** The design's surfaces as stored: tile settings plus the quantity the customer saw. */
export function toDesignSurfaces(
  design: RoomDesign,
  rows: SurfaceQuantity[],
  ids: readonly SurfaceId[] = SURFACE_IDS,
): DesignSurface[] {
  return ids.map((id) => {
    const s = design.surfaces[id];
    const row = rows.find((r) => r.surface === id);
    return {
      id,
      productId: row ? s.productId : null,
      pattern: s.pattern,
      orientation: s.orientation,
      groutMm: s.groutMm,
      groutColour: s.groutColour,
      offsetU: s.offsetU,
      offsetV: s.offsetV,
      randomRotation: s.randomRotation,
      tiledHeightMm: s.tiledHeightMm,
      paint: s.paint,
      boxes: row?.boxes ?? 0,
      areaM2: row ? Math.round((row.areaSqft / M2_TO_SQFT) * 100) / 100 : 0,
    };
  });
}

export function toDesignRoom(design: RoomDesign): DesignRoom {
  return { ...design.room, openings: design.room.openings.map((o) => ({ ...o })), lighting: design.lighting };
}

/** The working design from a stored one. Surfaces that were not stored (e.g. the photo's front wall) stay plain. */
export function toRoomDesign(room: DesignRoom, surfaces: DesignSurface[]): RoomDesign {
  const { lighting, ...spec } = room;
  const out = Object.fromEntries(SURFACE_IDS.map((id) => [id, defaultSurface()])) as Record<
    SurfaceId,
    SurfaceDesign
  >;
  for (const s of surfaces) {
    const { id, boxes: _boxes, areaM2: _area, ...rest } = s;
    out[id] = { ...rest };
  }
  return { room: { ...spec, openings: spec.openings.map((o) => ({ ...o })) }, surfaces: out, lighting };
}

const pt = (p: Pt): [number, number] => [p[0], p[1]];

const maskToRle = (m: BinaryMask) => ({ width: m.width, height: m.height, rle: encodeRle(m) });

/** Photo marks for storage. Needs a scale: a design is only saved once tiles are shown. */
export function toCamera(setup: PhotoSetup): DesignCamera | null {
  if (!setup.scale) return null;
  const masks: DesignCamera['masks'] = {};
  for (const kind of ['floor', 'walls'] as SurfaceKind[]) {
    const m = setup.masks[kind];
    if (m) masks[kind] = maskToRle(m);
  }
  return {
    focal35: setup.focal35,
    lens: setup.lens,
    quad: setup.quad.map(pt),
    scale: { ...setup.scale },
    bases: Object.fromEntries(
      Object.entries(setup.bases).map(([k, b]) => [k, { p1: pt(b.p1), p2: pt(b.p2) }]),
    ),
    outlines: Object.fromEntries(Object.entries(setup.outlines).map(([k, o]) => [k, o.map(pt)])),
    masks,
    prompts: { ...setup.prompts },
  };
}

/** The photo setup from stored marks. A mask that no longer decodes is dropped (the outline still works). */
export function fromCamera(camera: DesignCamera, width: number, height: number): PhotoSetup {
  const masks: PhotoSetup['masks'] = {};
  for (const kind of ['floor', 'walls'] as SurfaceKind[]) {
    const m = camera.masks[kind];
    const decoded = m ? decodeRle(m.rle, m.width, m.height) : null;
    if (decoded) masks[kind] = decoded;
  }
  return {
    width,
    height,
    focal35: camera.focal35,
    lens: camera.lens,
    quad: camera.quad.map(pt),
    scale: { ...camera.scale },
    bases: { ...camera.bases },
    outlines: { ...camera.outlines },
    masks,
    prompts: { ...camera.prompts },
  };
}

/** Body for a new 3D room design. */
export function roomDesignInput(
  title: string,
  design: RoomDesign,
  rows: SurfaceQuantity[],
  thumbKey: string,
): DesignInput {
  return {
    title,
    mode: 'room3d',
    roomType: design.room.type,
    room: toDesignRoom(design),
    surfaces: toDesignSurfaces(design, rows),
    camera: null,
    photo: null,
    thumbKey,
  };
}

/** Body for a new photo design (or a live AR snapshot, which is stored the same way). */
export function photoDesignInput(
  title: string,
  design: RoomDesign,
  rows: SurfaceQuantity[],
  setup: PhotoSetup,
  photoKey: string,
  thumbKey: string,
  mode: 'photo' | 'ar' = 'photo',
): DesignInput | null {
  const camera = toCamera(setup);
  if (!camera) return null;
  return {
    title,
    mode,
    roomType: design.room.type,
    room: toDesignRoom(design),
    surfaces: toDesignSurfaces(design, rows, PHOTO_SURFACES),
    camera,
    photo: { key: photoKey, width: setup.width, height: setup.height },
    thumbKey,
  };
}

export interface ProductTotal {
  productId: string;
  surfaces: SurfaceId[];
  boxes: number;
}

/** Boxes per product across surfaces, in surface order. */
export function productTotals(
  surfaces: readonly { id?: SurfaceId; surface?: SurfaceId; productId: string | null; boxes: number }[],
): ProductTotal[] {
  const out = new Map<string, ProductTotal>();
  for (const s of surfaces) {
    if (!s.productId) continue;
    const id = (s.id ?? s.surface)!;
    const cur = out.get(s.productId) ?? { productId: s.productId, surfaces: [], boxes: 0 };
    cur.surfaces.push(id);
    cur.boxes += s.boxes;
    out.set(s.productId, cur);
  }
  return [...out.values()];
}

/** RFQ form link prefilled with every product and its boxes: `/rfq/new?items=<id>:<boxes>&…&title=…`. */
export function rfqHref(totals: readonly ProductTotal[], title?: string): string {
  const q = new URLSearchParams();
  for (const t of totals) if (t.boxes > 0) q.append('items', `${t.productId}:${t.boxes}`);
  if (title) q.set('title', title);
  return `/rfq/new?${q.toString()}`;
}

/** Parses `items=<id>:<boxes>` values from the RFQ link (unknown or invalid entries are skipped; ids merge). */
export function parseRfqItems(values: readonly string[]): { productId: string; boxes: number }[] {
  const out = new Map<string, number>();
  for (const v of values) {
    const i = v.lastIndexOf(':');
    if (i <= 0) continue;
    const id = v.slice(0, i).trim();
    const boxes = Number(v.slice(i + 1));
    if (!id || !Number.isInteger(boxes) || boxes < 1 || boxes > 100000) continue;
    out.set(id, (out.get(id) ?? 0) + boxes);
  }
  return [...out.entries()].slice(0, 12).map(([productId, boxes]) => ({ productId, boxes }));
}

/** A default title: room type and date, e.g. "Living room · 13 Dec". */
export function defaultTitle(roomName: string, date: string): string {
  return `${roomName} · ${date}`.slice(0, MAX_TITLE);
}
