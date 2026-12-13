import { z } from 'zod';
import {
  SegmentResult,
  DepthResult,
  Surface,
  type AssetInput,
  type AssetStatus,
  type PartnerVizStats,
  type RecommendInput,
  type RecommendResult,
  type StatsRange,
  type UploadTicket,
  type VizStats,
} from '@/contracts';
import { realApi } from './http';
import { BackendAssetPage, BackendDeleted, BackendUploadTicket, BackendVisualizerAsset } from './schemas';
import { mapVisualizerAsset } from './mappers';

const BackendRecommendResult = z.object({
  source: z.enum(['ai', 'rules']),
  designs: z.array(
    z.object({
      items: z.array(z.object({ surface: Surface, productId: z.number(), reason: z.string() })),
      estimatedCostTaka: z.number().nullable(),
    }),
  ),
});

const BackendStatsProduct = z.object({
  productId: z.number(),
  name: z.string().nullable(),
  brand: z.string().nullable(),
  try: z.number(),
  save: z.number(),
  share: z.number().optional(),
  rfq: z.number(),
  cart: z.number(),
});
const BackendStatsBase = z.object({
  from: z.string(),
  to: z.string(),
  products: z.array(BackendStatsProduct),
});
const BackendVizStats = BackendStatsBase.extend({
  totals: z.object({
    try: z.number(),
    save: z.number(),
    share: z.number(),
    rfq: z.number(),
    cart: z.number(),
  }),
  sessions: z.number(),
  convertingSessions: z.number(),
  catalogue: z.object({ readyProducts: z.number(), pendingAssets: z.number() }),
});
const BackendPartnerVizStats = BackendStatsBase.extend({
  totals: z.object({ try: z.number(), save: z.number(), rfq: z.number(), cart: z.number() }),
  listedProducts: z.number(),
});
const withStringIds = <T extends { productId: number }>(rows: T[]) =>
  rows.map((r) => ({ ...r, productId: String(r.productId) }));

const toBackendInput = (b: AssetInput & { status?: 'pending' | 'approved' }) => ({
  ...b,
  productId: Number(b.productId),
  source: b.source.toUpperCase(),
  ...(b.status && { status: b.status.toUpperCase() }),
});

/** Visualizer textures on the Express backend (documentation/api.md, "Visualizer"). */
export const realVisualizer = {
  /** Same shape on both sides, so the frontend contract parses it directly. */
  segment: (photo: Blob, prompts: [number, number, 0 | 1][][]) =>
    realApi('/visualizer/segment', SegmentResult, {
      method: 'POST',
      rawBody: photo,
      query: { prompts: JSON.stringify(prompts) },
      auth: true,
    }),
  depth: (photo: Blob) =>
    realApi('/visualizer/depth', DepthResult, { method: 'POST', rawBody: photo, auth: true }),
  /** Prices are taka on the backend and paisa here; product ids are numbers there and strings here. */
  async recommend({ budget, ...b }: RecommendInput): Promise<RecommendResult> {
    const r = await realApi('/visualizer/recommend', BackendRecommendResult, {
      method: 'POST',
      body: { ...b, budgetTaka: budget === null ? null : budget / 100 },
      auth: true,
    });
    return {
      source: r.source,
      designs: r.designs.map((d) => ({
        items: d.items.map((i) => ({ ...i, productId: String(i.productId) })),
        estimatedCost: d.estimatedCostTaka === null ? null : Math.round(d.estimatedCostTaka * 100),
      })),
    };
  },
  async adminStats(range: StatsRange): Promise<VizStats> {
    const r = await realApi('/admin/visualizer/stats', BackendVizStats, { query: { ...range }, auth: true });
    return { ...r, products: withStringIds(r.products) };
  },
  async partnerStats(range: StatsRange): Promise<PartnerVizStats> {
    const r = await realApi('/partner/analytics/visualizer', BackendPartnerVizStats, {
      query: { ...range },
      auth: true,
    });
    return { ...r, products: withStringIds(r.products) };
  },
  requestFaceUpload: (b: { productId: string; contentType: string; bytes: number }): Promise<UploadTicket> =>
    realApi('/visualizer/uploads', BackendUploadTicket, {
      method: 'POST',
      body: { kind: 'face', ...b, productId: Number(b.productId) },
      auth: true,
    }),
  async partnerAssets(productId?: string) {
    const items = await realApi('/partner/visualizer-assets', z.array(BackendVisualizerAsset), {
      query: { productId },
      auth: true,
    });
    return items.map(mapVisualizerAsset);
  },
  async createPartnerAsset(b: AssetInput) {
    return mapVisualizerAsset(
      await realApi('/partner/visualizer-assets', BackendVisualizerAsset, {
        method: 'POST',
        body: toBackendInput(b),
        auth: true,
      }),
    );
  },
  async updatePartnerAsset(id: string, b: Partial<Omit<AssetInput, 'productId'>>) {
    const body = { ...b, ...(b.source && { source: b.source.toUpperCase() }) };
    return mapVisualizerAsset(
      await realApi(`/partner/visualizer-assets/${id}`, BackendVisualizerAsset, {
        method: 'PATCH',
        body,
        auth: true,
      }),
    );
  },
  async adminAssets(q: { status?: AssetStatus; productId?: string; page?: number }) {
    const r = await realApi('/admin/visualizer-assets', BackendAssetPage, {
      query: { status: q.status?.toUpperCase(), productId: q.productId, page: q.page },
      auth: true,
    });
    return { items: r.items.map(mapVisualizerAsset), total: r.total };
  },
  async createAdminAsset(b: AssetInput & { status?: 'pending' | 'approved' }) {
    return mapVisualizerAsset(
      await realApi('/admin/visualizer-assets', BackendVisualizerAsset, {
        method: 'POST',
        body: toBackendInput(b),
        auth: true,
      }),
    );
  },
  async reviewAsset(id: string, status: 'approved' | 'rejected', reviewNote?: string) {
    return mapVisualizerAsset(
      await realApi(`/admin/visualizer-assets/${id}`, BackendVisualizerAsset, {
        method: 'PATCH',
        body: { status: status.toUpperCase(), reviewNote },
        auth: true,
      }),
    );
  },
  deleteAsset: (id: string) =>
    realApi(`/admin/visualizer-assets/${id}`, BackendDeleted, { method: 'DELETE', auth: true }),
};
