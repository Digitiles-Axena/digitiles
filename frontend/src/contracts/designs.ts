import { z } from 'zod';
import { IsoDate, LocalizedText } from './common';

/**
 * Saved visualizer designs (documentation/visualizer/06-data-api-assets.md, "Designs"). Sizes are millimetres; photo
 * marks are photo pixels. The room photo is private to the owner; a share link shows only the rendered image.
 */
/** `ar`: a live AR snapshot, kept and reopened as a photo design (camera image plus marks solved from tracking). */
export const DesignMode = z.enum(['photo', 'room3d', 'ar']);
export type DesignMode = z.infer<typeof DesignMode>;
/** True for designs built on a room photo (photo mode and live AR snapshots). */
export const isPhotoMode = (m: DesignMode) => m !== 'room3d';

export const DesignRoomType = z.enum(['bathroom', 'kitchen', 'living', 'bedroom', 'balcony', 'office']);
export const DesignSurfaceId = z.enum(['floor', 'wall-0', 'wall-1', 'wall-2', 'wall-3']);
export type DesignSurfaceId = z.infer<typeof DesignSurfaceId>;

const Point = z.tuple([z.number(), z.number()]);

export const DesignOpening = z.object({
  id: z.string(),
  kind: z.enum(['door', 'window']),
  wall: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  offsetMm: z.number(),
  widthMm: z.number(),
  heightMm: z.number(),
  sillMm: z.number(),
});

export const DesignRoom = z.object({
  type: DesignRoomType,
  lengthMm: z.number(),
  widthMm: z.number(),
  heightMm: z.number(),
  openings: z.array(DesignOpening),
  lighting: z.enum(['daylight', 'evening', 'cool']),
});
export type DesignRoom = z.infer<typeof DesignRoom>;

/** One surface's tiles, plus the quantity shown when it was saved (for the share page, compare and RFQ). */
export const DesignSurface = z.object({
  id: DesignSurfaceId,
  productId: z.string().nullable(),
  pattern: z.enum(['straight', 'brick-half', 'brick-third', 'diagonal', 'herringbone']),
  orientation: z.union([z.literal(0), z.literal(90)]),
  groutMm: z.number(),
  groutColour: z.string(),
  offsetU: z.number(),
  offsetV: z.number(),
  randomRotation: z.boolean(),
  tiledHeightMm: z.number().nullable(),
  paint: z.string(),
  boxes: z.number().int().nonnegative(),
  areaM2: z.number().nonnegative(),
});
export type DesignSurface = z.infer<typeof DesignSurface>;

/** A detected area, run-length encoded (runs alternate, starting with 0s). */
export const DesignMask = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  rle: z.array(z.number().int().nonnegative()),
});

const PhotoWall = z.enum(['wall-0', 'wall-1', 'wall-3']);
const PhotoSurface = z.enum(['floor', 'wall-0', 'wall-1', 'wall-3']);
const Kind = z.enum(['floor', 'walls']);

/** Photo mode marks: everything needed to rebuild the scene on the same photo. */
export const DesignCamera = z.object({
  focal35: z.number().nullable(),
  lens: z.enum(['exif', 'auto', 'ultrawide', 'main', 'zoom']),
  quad: z.array(Point).length(4),
  scale: z.object({ edge: z.enum(['back', 'right', 'front', 'left']), mm: z.number() }),
  bases: z.record(PhotoWall, z.object({ p1: Point, p2: Point })).default({}),
  outlines: z.record(PhotoSurface, z.array(Point)).default({}),
  masks: z.record(Kind, DesignMask).default({}),
  prompts: z
    .record(Kind, z.array(z.tuple([z.number(), z.number(), z.union([z.literal(0), z.literal(1)])])))
    .default({}),
});
export type DesignCamera = z.infer<typeof DesignCamera>;

export const Design = z.object({
  id: z.string(),
  title: z.string(),
  mode: DesignMode,
  roomType: DesignRoomType,
  room: DesignRoom,
  camera: DesignCamera.nullable(),
  surfaces: z.array(DesignSurface),
  /** Owner only: a short-lived link to the room photo. */
  photo: z.object({ url: z.string(), width: z.number().int(), height: z.number().int() }).nullable(),
  thumbUrl: z.string().nullable(),
  shareUrl: z.string().nullable(),
  createdAt: IsoDate,
  updatedAt: IsoDate,
});
export type Design = z.infer<typeof Design>;

export const DesignSummary = z.object({
  id: z.string(),
  title: z.string(),
  mode: DesignMode,
  roomType: DesignRoomType,
  thumbUrl: z.string().nullable(),
  products: z.array(z.object({ productId: z.string(), surface: DesignSurfaceId, boxes: z.number().int() })),
  shareUrl: z.string().nullable(),
  createdAt: IsoDate,
  updatedAt: IsoDate,
});
export type DesignSummary = z.infer<typeof DesignSummary>;

/** What a share link shows: the rendered image and the products, never the room photo or the owner. */
export const SharedDesign = z.object({
  title: z.string(),
  mode: DesignMode,
  roomType: DesignRoomType,
  imageUrl: z.string().nullable(),
  products: z.array(
    z.object({
      id: z.string(),
      /** For the product page link. */
      slug: z.string(),
      name: LocalizedText,
      brand: z.string().nullable(),
      size: z.string().nullable(),
      imageUrl: z.string().nullable(),
      surfaces: z.array(DesignSurfaceId),
      quantityBoxes: z.number().int(),
    }),
  ),
  sharedAt: IsoDate.nullable(),
});
export type SharedDesign = z.infer<typeof SharedDesign>;

export const ShareResult = z.object({ shareUrl: z.string().nullable() });
export type ShareResult = z.infer<typeof ShareResult>;

/** Body of POST /designs (PATCH takes any of title, room, surfaces, camera, thumbKey). */
export interface DesignInput {
  title: string;
  mode: DesignMode;
  roomType: z.infer<typeof DesignRoomType>;
  room: DesignRoom;
  surfaces: DesignSurface[];
  camera: DesignCamera | null;
  photo: { key: string; width: number; height: number } | null;
  thumbKey: string;
}
export type DesignPatch = Partial<Pick<DesignInput, 'title' | 'room' | 'surfaces' | 'camera' | 'thumbKey'>>;
