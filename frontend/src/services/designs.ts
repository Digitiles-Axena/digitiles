import { z } from 'zod';
import {
  Design,
  DesignSummary,
  ShareResult,
  SharedDesign,
  UploadTicket,
  type DesignInput,
  type DesignPatch,
} from '@/contracts';
import { api } from './http';
import { isReal } from './real/config';
import { realDesigns } from './real/designs';
import { putFile } from './visualizer';
import { catalogService } from './catalog';
import { cartService } from './commerce';
import { totalStock } from '@/domain/lots';
import type { ProductTotal } from '@/domain/designs';

const real = () => isReal('visualizer');
const Deleted = z.object({ id: z.string(), deleted: z.literal(true) });

/**
 * Saved visualizer designs. Live with the 'visualizer' area (room photos in the private R2 bucket); otherwise the
 * mock API keeps them in this browser (designs in local storage, images in IndexedDB).
 */
export const designService = {
  list: () => (real() ? realDesigns.list() : api('/designs', z.array(DesignSummary))),
  get: (id: string) => (real() ? realDesigns.get(id) : api(`/designs/${encodeURIComponent(id)}`, Design)),
  create: (b: DesignInput) =>
    real() ? realDesigns.create(b) : api('/designs', Design, { method: 'POST', body: b }),
  update: (id: string, b: DesignPatch) =>
    real()
      ? realDesigns.update(id, b)
      : api(`/designs/${encodeURIComponent(id)}`, Design, { method: 'PATCH', body: b }),
  remove: (id: string) =>
    real()
      ? realDesigns.remove(id)
      : api(`/designs/${encodeURIComponent(id)}`, Deleted, { method: 'DELETE' }),
  share: (id: string) =>
    real()
      ? realDesigns.share(id)
      : api(`/designs/${encodeURIComponent(id)}/share`, ShareResult, { method: 'POST' }),
  unshare: (id: string) =>
    real()
      ? realDesigns.unshare(id)
      : api(`/designs/${encodeURIComponent(id)}/share`, ShareResult, { method: 'DELETE' }),
  /** Public: what a share link shows. */
  shared: (token: string) =>
    real() ? realDesigns.shared(token) : api(`/shared/designs/${encodeURIComponent(token)}`, SharedDesign),
  requestUpload: (b: { kind: 'room' | 'thumb'; contentType: string; bytes: number }) =>
    real()
      ? realDesigns.requestUpload(b)
      : api('/visualizer/uploads', UploadTicket, { method: 'POST', body: b }),
};

/** Uploads a design image (room photo or rendered image) and returns its key. */
export async function uploadDesignImage(kind: 'room' | 'thumb', file: Blob): Promise<string> {
  const ticket = await designService.requestUpload({ kind, contentType: file.type, bytes: file.size });
  await putFile(ticket, file);
  return ticket.key;
}

/**
 * Adds every product of a design to the cart with its boxes. Each product comes from its cheapest in-stock offer: the
 * backend picks the cheapest dealer listing; the mock picks the cheapest variant with stock. Returns the products that
 * could not be added (not sold, out of stock).
 */
export async function addTotalsToCart(
  totals: readonly ProductTotal[],
): Promise<{ added: number; failed: string[] }> {
  let added = 0;
  const failed: string[] = [];
  for (const t of totals) {
    if (t.boxes <= 0) continue;
    try {
      if (isReal('cart')) {
        await cartService.add(t.productId, '', t.boxes);
      } else {
        const d = await catalogService.product(t.productId);
        const v = [...d.product.variants]
          .filter((x) => totalStock(x.lots) > 0)
          .sort((a, b) => a.pricePerBox - b.pricePerBox)[0];
        if (!v) throw new Error('out of stock');
        await cartService.add(d.product.id, v.id, t.boxes);
      }
      added += 1;
    } catch {
      failed.push(t.productId);
    }
  }
  return { added, failed };
}
