import { z } from 'zod';
import {
  AssetPage,
  PartnerVizStats,
  RecommendResult,
  VizStats,
  SegmentResult,
  DepthResult,
  UploadTicket,
  VisualizerAsset,
  type AssetInput,
  type AssetStatus,
  type LocalizedText,
  type RecommendInput,
  type StatsRange,
} from '@/contracts';
import { api, ApiError } from './http';
import { isReal } from './real/config';
import { realVisualizer } from './real/visualizer';

const real = () => isReal('visualizer');
const Deleted = z.object({ id: z.union([z.string(), z.number()]), deleted: z.literal(true) });

/** Visualizer textures: upload, partner submission, admin review. Mock API unless the 'visualizer' area is live. */
export const visualizerService = {
  /** Server surface detection: `prompts` are point sets in photo fractions, [x, y, label]. */
  segment: (photo: Blob, prompts: [number, number, 0 | 1][][]) =>
    real()
      ? realVisualizer.segment(photo, prompts)
      : api('/visualizer/segment', SegmentResult, {
          method: 'POST',
          rawBody: photo,
          query: { prompts: JSON.stringify(prompts) },
        }),

  /** Server room depth for the layout step (the photo is used and not kept). */
  depth: (photo: Blob) =>
    real()
      ? realVisualizer.depth(photo)
      : api('/visualizer/depth', DepthResult, { method: 'POST', rawBody: photo }),

  /** Tile suggestions from the catalogue: AI picks checked by the server, or ranked rules (`source`). */
  recommend: (b: RecommendInput) =>
    real()
      ? realVisualizer.recommend(b)
      : api('/visualizer/recommend', RecommendResult, { method: 'POST', body: b }),

  /** Visualizer activity for the whole platform (admin). */
  adminStats: (range: StatsRange) =>
    real()
      ? realVisualizer.adminStats(range)
      : api('/admin/visualizer/stats', VizStats, { query: { ...range } }),
  /** Visualizer activity for the signed-in partner's own products. */
  partnerStats: (range: StatsRange) =>
    real()
      ? realVisualizer.partnerStats(range)
      : api('/partner/analytics/visualizer', PartnerVizStats, { query: { ...range } }),

  requestFaceUpload: (b: { productId: string; contentType: string; bytes: number }) =>
    real()
      ? realVisualizer.requestFaceUpload(b)
      : api('/visualizer/uploads', UploadTicket, { method: 'POST', body: { kind: 'face', ...b } }),

  partnerAssets: (productId?: string) =>
    real()
      ? realVisualizer.partnerAssets(productId)
      : api('/partner/visualizer-assets', z.array(VisualizerAsset), { query: { productId } }),
  createPartnerAsset: (b: AssetInput) =>
    real()
      ? realVisualizer.createPartnerAsset(b)
      : api('/partner/visualizer-assets', VisualizerAsset, { method: 'POST', body: b }),
  updatePartnerAsset: (id: string, b: Partial<Omit<AssetInput, 'productId'>>) =>
    real()
      ? realVisualizer.updatePartnerAsset(id, b)
      : api(`/partner/visualizer-assets/${id}`, VisualizerAsset, { method: 'PATCH', body: b }),

  adminAssets: (q: { status?: AssetStatus; productId?: string; page?: number } = {}) =>
    real() ? realVisualizer.adminAssets(q) : api('/admin/visualizer-assets', AssetPage, { query: q }),
  createAdminAsset: (b: AssetInput & { status?: 'pending' | 'approved' }) =>
    real()
      ? realVisualizer.createAdminAsset(b)
      : api('/admin/visualizer-assets', VisualizerAsset, { method: 'POST', body: b }),
  reviewAsset: (id: string, status: 'approved' | 'rejected', reviewNote?: string) =>
    real()
      ? realVisualizer.reviewAsset(id, status, reviewNote)
      : api(`/admin/visualizer-assets/${id}`, VisualizerAsset, {
          method: 'PATCH',
          body: { status, reviewNote },
        }),
  deleteAsset: (id: string) =>
    real()
      ? realVisualizer.deleteAsset(id)
      : api(`/admin/visualizer-assets/${id}`, Deleted, { method: 'DELETE' }),
};

const UPLOAD_FAILED: LocalizedText = {
  bn: 'ছবি আপলোড হয়নি। আবার চেষ্টা করুন।',
  en: 'The image could not be uploaded. Please try again.',
};

/** PUTs a file to a presigned URL (R2 in live mode, the mock file store otherwise). */
export async function putFile(ticket: UploadTicket, file: Blob): Promise<void> {
  let res: Response;
  try {
    res = await fetch(ticket.uploadUrl, { method: 'PUT', headers: ticket.headers, body: file });
  } catch {
    throw new ApiError('SERVER_ERROR', 0, UPLOAD_FAILED);
  }
  if (!res.ok) throw new ApiError('SERVER_ERROR', res.status, UPLOAD_FAILED);
}

/** Requests an upload ticket for one face image and uploads it. Returns the stored key. */
export async function uploadFace(productId: string, file: Blob): Promise<UploadTicket> {
  const ticket = await visualizerService.requestFaceUpload({
    productId,
    contentType: file.type,
    bytes: file.size,
  });
  await putFile(ticket, file);
  return ticket;
}
