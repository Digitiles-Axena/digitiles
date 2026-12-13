import { z } from 'zod';
import { IsoDate } from './common';

export const SkuDemand = z.object({
  variantId: z.string(),
  sku: z.string(),
  name: z.string(),
  stockBoxes: z.number().int(),
  leadTimeDays: z.number().int(),
  /** boxes sold per day, oldest first, last 90 days */
  daily: z.array(z.number().int()).length(90),
});
export type SkuDemand = z.infer<typeof SkuDemand>;

export const PartnerStats = z.object({
  activeProducts: z.number(),
  newInquiries: z.number(),
  pendingQuotations: z.number(),
  activeOrders: z.number(),
  profileCompletion: z.number(),
});
export const ProStats = z.object({
  newRequests: z.number(),
  upcomingBookings: z.number(),
  activeProjects: z.number(),
  rating: z.number(),
});
export const CustomerStats = z.object({
  inquiries: z.number(),
  newQuotations: z.number(),
  activeOrders: z.number(),
  saved: z.number(),
});

export const ImportJob = z.object({
  id: z.string(),
  fileName: z.string(),
  rows: z.number(),
  accepted: z.number(),
  errors: z.array(z.object({ row: z.number(), message: z.string() })),
  at: IsoDate,
});
