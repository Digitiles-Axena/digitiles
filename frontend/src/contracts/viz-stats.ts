import { z } from 'zod';
import { IsoDate } from './common';

/** Visualizer analytics (documentation/visualizer/06-data-api-assets.md, "Analytics"). Counts only, no customers. */
export const VizEventType = z.enum(['TRY', 'SAVE', 'SHARE', 'RFQ', 'CART']);
export type VizEventType = z.infer<typeof VizEventType>;

const Count = z.number().int().nonnegative();

export const VizStatsProduct = z.object({
  productId: z.string(),
  name: z.string().nullable(),
  brand: z.string().nullable(),
  try: Count,
  save: Count,
  share: Count.optional(),
  rfq: Count,
  cart: Count,
});
export type VizStatsProduct = z.infer<typeof VizStatsProduct>;

/** Platform view (admin): every product, plus sessions and catalogue readiness. */
export const VizStats = z.object({
  from: IsoDate,
  to: IsoDate,
  totals: z.object({ try: Count, save: Count, share: Count, rfq: Count, cart: Count }),
  products: z.array(VizStatsProduct),
  sessions: Count,
  /** Sessions with a quotation request or an add to cart from the visualizer. */
  convertingSessions: Count,
  catalogue: z.object({ readyProducts: Count, pendingAssets: Count }),
});
export type VizStats = z.infer<typeof VizStats>;

/** Partner view: their own listed products only; no sessions and no shares. */
export const PartnerVizStats = z.object({
  from: IsoDate,
  to: IsoDate,
  totals: z.object({ try: Count, save: Count, rfq: Count, cart: Count }),
  products: z.array(VizStatsProduct),
  listedProducts: Count,
});
export type PartnerVizStats = z.infer<typeof PartnerVizStats>;

/** A date range as the stats endpoints take it: YYYY-MM-DD, both days included. */
export interface StatsRange {
  from: string;
  to: string;
}
