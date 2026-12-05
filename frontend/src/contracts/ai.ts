import { z } from 'zod';
import { LocalizedText } from './common';
import { ProductCard } from './catalog';

export const AiCitation = z.object({
  productId: z.string(),
  slug: z.string(),
  label: z.string(),
  chunk: z.enum(['record', 'spec', 'price']),
});

/** Exact model IDs per pipeline stage — shown under every answer (Section 11, rule 7). */
export const AiModels = z.object({ guard: z.string(), embed: z.string(), generate: z.string() });

export const AiAnswer = z.object({
  id: z.string(),
  status: z.enum(['answered', 'refused', 'error']),
  text: LocalizedText,
  citations: z.array(AiCitation),
  products: z.array(ProductCard),
  estimate: z
    .object({
      areaSqft: z.number(),
      wastagePct: z.number(),
      boxes: z.number(),
      budgetPaisa: z.number().optional(),
    })
    .nullable(),
  models: AiModels,
  beta: z.literal(true),
});
export type AiAnswer = z.infer<typeof AiAnswer>;
export const AiAskRequest = z.object({ question: z.string().max(500), locale: z.enum(['bn', 'en']) });
