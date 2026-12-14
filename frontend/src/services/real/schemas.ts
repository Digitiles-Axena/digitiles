import { z } from 'zod';

/** Response shapes of the Express backend (documentation/api.md). Not the frontend contracts. */
export const BackendRole = z.enum(['CUSTOMER', 'PARTNER', 'PROFESSIONAL', 'LOGISTICS', 'ADMIN']);
export type BackendRole = z.infer<typeof BackendRole>;

export const BackendUser = z.object({
  id: z.number(),
  username: z.string(),
  email: z.string(),
  roles: z.array(z.string()),
  // Optional until backend ships main/sub admin: { level: 'main'|'sub', permissions: string[] }
  admin: z
    .object({ level: z.enum(['main', 'sub']), permissions: z.array(z.string()).default([]) })
    .optional(),
});
export type BackendUser = z.infer<typeof BackendUser>;

export const BackendAuth = z.object({ token: z.string(), user: BackendUser });

export const BackendCategory = z.object({
  id: z.number(),
  name: z.string(),
  description: z.string().nullable().optional(),
});
export type BackendCategory = z.infer<typeof BackendCategory>;

export const BackendListing = z.object({
  id: z.number(),
  pricePerBox: z.number(),
  availability: z.enum(['IN_STOCK', 'OUT_OF_STOCK']),
  partner: z.object({ id: z.number(), username: z.string() }),
});

export const BackendVisualizerInfo = z.object({
  assetId: z.number(),
  widthMm: z.number(),
  lengthMm: z.number(),
  thicknessMm: z.number().nullable(),
  surfaces: z.array(z.enum(['floor', 'wall'])),
  finish: z.string().nullable(),
  roughness: z.number().nullable(),
  allowRotation: z.boolean(),
  faces: z.array(z.object({ url: z.string(), width: z.number(), height: z.number() })),
});
export type BackendVisualizerInfo = z.infer<typeof BackendVisualizerInfo>;

export const BackendProduct = z.object({
  id: z.number(),
  categoryId: z.number(),
  name: z.string(),
  description: z.string().nullable().optional(),
  sku: z.string().nullable().optional(),
  brand: z.string().nullable().optional(),
  size: z.string().nullable().optional(),
  finish: z.string().nullable().optional(),
  sqftPerBox: z.number().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  colour: z.string().nullable().optional(),
  pattern: z.string().nullable().optional(),
  styleTags: z.array(z.string()).optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
  category: BackendCategory.optional(),
  listings: z.array(BackendListing).default([]),
  lowestPrice: z.number().nullable().optional(),
  /** Sent by backends with the visualizer migration; null when the product is not visualizer-ready. */
  visualizer: BackendVisualizerInfo.nullable().optional(),
});
export type BackendProduct = z.infer<typeof BackendProduct>;

export const BackendProductPage = z.object({
  items: z.array(BackendProduct),
  page: z.number(),
  limit: z.number(),
  total: z.number(),
  totalPages: z.number(),
});

export const BackendMyApplication = z.object({
  id: z.number(),
  role: z.string(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']),
  note: z.string().nullable().optional(),
  appliedAt: z.string(),
  reviewedAt: z.string().nullable().optional(),
});
export const BackendAdminApplication = z.object({
  id: z.number(),
  user: z.object({ id: z.number(), username: z.string(), email: z.string() }),
  role: z.string(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).default('PENDING'),
  note: z.string().nullable().optional(),
  appliedAt: z.string(),
});
export const BackendApplicationCreated = z.object({
  id: z.number(),
  role: z.string(),
  status: z.enum(['PENDING', 'APPROVED', 'REJECTED']),
});
export const BackendDecision = z.object({ id: z.number(), status: z.enum(['APPROVED', 'REJECTED']) });

export const BackendMyListing = z.object({
  id: z.number(),
  productId: z.number(),
  pricePerBox: z.number(),
  availability: z.enum(['IN_STOCK', 'OUT_OF_STOCK']),
  updatedAt: z.string(),
  product: z.object({
    id: z.number(),
    name: z.string(),
    brand: z.string().nullable().optional(),
    size: z.string().nullable().optional(),
    finish: z.string().nullable().optional(),
    sqftPerBox: z.number().nullable().optional(),
  }),
});
export type BackendMyListing = z.infer<typeof BackendMyListing>;

export const BackendDeleted = z.object({ id: z.number(), deleted: z.literal(true) });

/** POST /api/calculator/tiles (documentation/api.md, "Tile calculator"). */
export const BackendTileCalc = z.object({
  areaSqft: z.number(),
  wastagePercent: z.number(),
  totalSqftNeeded: z.number(),
  boxesNeeded: z.number(),
  totalSqftPurchased: z.number(),
  tilesNeeded: z.number().optional(),
});
export type BackendTileCalc = z.infer<typeof BackendTileCalc>;

/** POST /api/calculator/advice: the box calculation plus Gemini's installation advice (null when unavailable). */
export const BackendTileAdvice = z.object({
  calculation: BackendTileCalc,
  advice: z.string().nullable(),
  adviceError: z.string().nullable().optional(),
  language: z.enum(['en', 'bn']),
});
export type BackendTileAdvice = z.infer<typeof BackendTileAdvice>;

const BackendAssetStatus = z.enum(['DRAFT', 'PENDING', 'APPROVED', 'REJECTED']);
const BackendAssetSource = z.enum(['CATALOGUE_CROP', 'MANUFACTURER', 'PHOTO']);

export const BackendVisualizerAsset = z.object({
  id: z.number(),
  productId: z.number(),
  status: BackendAssetStatus,
  source: BackendAssetSource,
  sourceRef: z.string().nullable(),
  widthMm: z.number(),
  lengthMm: z.number(),
  surfaces: z.array(z.enum(['floor', 'wall'])),
  finish: z.string().nullable(),
  roughness: z.number().nullable(),
  allowRotation: z.boolean(),
  faces: z.array(
    z.object({
      index: z.number(),
      key: z.string(),
      url: z.string().nullable(),
      width: z.number(),
      height: z.number(),
    }),
  ),
  reviewNote: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  product: z
    .object({ id: z.number(), name: z.string(), brand: z.string().nullable(), size: z.string().nullable() })
    .passthrough()
    .optional(),
  uploader: z.object({ id: z.number(), username: z.string() }).optional(),
});
export type BackendVisualizerAsset = z.infer<typeof BackendVisualizerAsset>;

export const BackendAssetPage = z.object({
  items: z.array(BackendVisualizerAsset),
  page: z.number(),
  limit: z.number(),
  total: z.number(),
  totalPages: z.number(),
});

export const BackendUploadTicket = z.object({
  key: z.string(),
  uploadUrl: z.string(),
  publicUrl: z.string().nullable(),
  expiresIn: z.number(),
  headers: z.record(z.string()),
});
