import { z } from 'zod';
import { IsoDate } from './common';

/** Visualizer textures and the product data the visualizer needs (documentation/visualizer/06-data-api-assets.md). */
export const Surface = z.enum(['floor', 'wall']);
export type Surface = z.infer<typeof Surface>;

export const AssetStatus = z.enum(['draft', 'pending', 'approved', 'rejected']);
export type AssetStatus = z.infer<typeof AssetStatus>;

export const AssetSource = z.enum(['catalogue_crop', 'manufacturer', 'photo']);
export type AssetSource = z.infer<typeof AssetSource>;

export const VisualizerFace = z.object({
  url: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});
export type VisualizerFace = z.infer<typeof VisualizerFace>;

/** Present on a product only when it is visualizer-ready (size, surfaces and an approved texture). */
export const VisualizerInfo = z.object({
  assetId: z.string(),
  widthMm: z.number().int(),
  lengthMm: z.number().int(),
  thicknessMm: z.number().nullable(),
  surfaces: z.array(Surface).min(1),
  finish: z.string().nullable(),
  roughness: z.number().nullable(),
  allowRotation: z.boolean(),
  faces: z.array(VisualizerFace).min(1),
});
export type VisualizerInfo = z.infer<typeof VisualizerInfo>;

export const AssetFace = VisualizerFace.extend({ index: z.number().int(), key: z.string() });
export type AssetFace = z.infer<typeof AssetFace>;

export const VisualizerAsset = z.object({
  id: z.string(),
  productId: z.string(),
  product: z
    .object({
      name: z.string(),
      brand: z.string().nullable(),
      size: z.string().nullable(),
    })
    .nullable(),
  status: AssetStatus,
  source: AssetSource,
  sourceRef: z.string().nullable(),
  widthMm: z.number().int(),
  lengthMm: z.number().int(),
  surfaces: z.array(Surface),
  finish: z.string().nullable(),
  allowRotation: z.boolean(),
  faces: z.array(AssetFace),
  uploaderName: z.string().nullable(),
  reviewNote: z.string().nullable(),
  reviewedAt: IsoDate.nullable(),
  createdAt: IsoDate,
  updatedAt: IsoDate,
});
export type VisualizerAsset = z.infer<typeof VisualizerAsset>;

export const AssetPage = z.object({ items: z.array(VisualizerAsset), total: z.number().int() });
export type AssetPage = z.infer<typeof AssetPage>;

export const AssetInput = z.object({
  productId: z.string(),
  source: AssetSource,
  sourceRef: z.string().max(200).nullable().optional(),
  widthMm: z.number().int().min(50).max(3000),
  lengthMm: z.number().int().min(50).max(3000),
  surfaces: z.array(Surface).min(1),
  finish: z.string().max(60).nullable().optional(),
  allowRotation: z.boolean(),
  faces: z
    .array(z.object({ key: z.string(), width: z.number().int(), height: z.number().int() }))
    .min(1)
    .max(8),
});
export type AssetInput = z.infer<typeof AssetInput>;

/** A presigned upload: PUT the file to uploadUrl with exactly these headers. */
export const UploadTicket = z.object({
  key: z.string(),
  uploadUrl: z.string(),
  publicUrl: z.string().nullable(),
  expiresIn: z.number(),
  headers: z.record(z.string()),
});
export type UploadTicket = z.infer<typeof UploadTicket>;

/**
 * Server surface detection (the fallback for phones that cannot run the model). The photo is sent as the request
 * body; each prompt set returns up to three candidate masks at the photo's size, run-length encoded (runs alternate,
 * starting with 0s).
 */
export const SegmentCandidate = z.object({
  rle: z.array(z.number().int().nonnegative()),
  score: z.number(),
  stability: z.number(),
});
export const SegmentResult = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  sets: z.array(z.object({ candidates: z.array(SegmentCandidate).max(3) })),
});
export type SegmentResult = z.infer<typeof SegmentResult>;

/**
 * Server room depth (the fallback for the room layout step). The photo is sent as the request body; the answer is
 * relative inverse depth (larger = nearer, any scale) at a small size, as base64 of 16-bit little-endian values,
 * row-major from the top-left.
 */
export const DepthResult = z.object({
  width: z.number().int().positive().max(1024),
  height: z.number().int().positive().max(1024),
  data: z.string().max(4_000_000),
});
export type DepthResult = z.infer<typeof DepthResult>;
