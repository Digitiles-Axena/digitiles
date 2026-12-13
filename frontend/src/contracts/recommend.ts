import { z } from 'zod';
import { Paisa } from './common';
import { DesignRoomType } from './designs';
import { Surface } from './visualizer';

/** Tile suggestions for the visualizer (documentation/visualizer/04-visualizer-ai-spec.md, "Recommendation pipeline"). */
export const StyleTag = z.enum(['modern', 'minimalist', 'luxury', 'contemporary', 'classic', 'industrial']);
export type StyleTag = z.infer<typeof StyleTag>;

export const TileColour = z.enum(['white', 'cream', 'beige', 'grey', 'black', 'brown', 'blue', 'green']);
export type TileColour = z.infer<typeof TileColour>;

export const RECOMMEND_MAX_TEXT = 300;

export const RecommendInput = z.object({
  roomType: DesignRoomType,
  style: StyleTag.nullable(),
  budget: Paisa.positive().nullable(),
  /** Tiled area per surface kind, when known: used for the cost estimate and the budget. */
  areaSqft: z.object({ floor: z.number().positive().optional(), wall: z.number().positive().optional() }),
  colours: z.array(TileColour),
  surfaces: z.array(Surface).min(1),
  text: z.string().max(RECOMMEND_MAX_TEXT),
  alternatives: z.number().int().min(1).max(3),
  locale: z.enum(['bn', 'en']),
});
export type RecommendInput = z.infer<typeof RecommendInput>;

export const RecommendItem = z.object({ surface: Surface, productId: z.string(), reason: z.string() });
export type RecommendItem = z.infer<typeof RecommendItem>;

export const RecommendResult = z.object({
  /** 'ai': picked by the AI from catalogue products (checked by the server); 'rules': ranked by filters. */
  source: z.enum(['ai', 'rules']),
  designs: z.array(z.object({ items: z.array(RecommendItem).min(1), estimatedCost: Paisa.nullable() })),
});
export type RecommendResult = z.infer<typeof RecommendResult>;
