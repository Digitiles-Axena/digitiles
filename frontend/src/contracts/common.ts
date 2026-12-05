import { z } from 'zod';

/** Bilingual text. Fallback: requested locale → bn → en (see lib/i18n-text.ts). */
export const LocalizedText = z.object({ bn: z.string(), en: z.string() });
export type LocalizedText = z.infer<typeof LocalizedText>;

/** Money always travels as integer paisa (1 BDT = 100 paisa). */
export const Paisa = z.number().int();
/** ISO-8601 UTC timestamp. Displayed in Asia/Dhaka. */
export const IsoDate = z.string();

export const paged = <T extends z.ZodTypeAny>(item: T) =>
  z.object({
    items: z.array(item),
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
  });
export type Paged<T> = { items: T[]; page: number; pageSize: number; total: number };

export const ErrorCode = z.enum([
  'VALIDATION',
  'UNAUTHENTICATED',
  'SESSION_EXPIRED',
  'PERMISSION_DENIED',
  'NOT_FOUND',
  'CONFLICT',
  'LOT_UNAVAILABLE',
  'INVALID_TRANSITION',
  'RATE_LIMITED',
  'SERVER_ERROR',
  'OFFLINE',
  'CONTRACT_MISMATCH',
]);
export type ErrorCode = z.infer<typeof ErrorCode>;

export const ApiErrorBody = z.object({
  code: ErrorCode,
  message: LocalizedText,
  details: z.record(z.unknown()).optional(),
});
export type ApiErrorBody = z.infer<typeof ApiErrorBody>;

/** A swatch describes how to draw a placeholder tile/product visual (no third-party photos). */
export const Swatch = z.object({
  base: z.string(),
  accent: z.string(),
  pattern: z.enum([
    'plain',
    'marble',
    'wood',
    'stone',
    'concrete',
    'mosaic',
    'terrazzo',
    'brick',
    'powder',
    'ceramic',
  ]),
});
export type Swatch = z.infer<typeof Swatch>;

export const Ok = z.object({ ok: z.literal(true) });
