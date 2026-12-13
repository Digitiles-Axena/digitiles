/**
 * Products as the visualizer sees them: true size in mm, and whether an approved photo texture exists.
 * Without one the tile is drawn as a labelled illustration from its colour swatch.
 */
import type { ProductCard } from '@/contracts';
import { parseTileSize } from '@/domain/calculator';
import { SURFACE_IDS, wallOf, type QuantityProduct, type RoomDesign, type SurfaceId } from '@/domain/room';
import type { SurfaceLook } from './room-canvas';
import { roughnessFor } from '../engine/finish';

export interface VizProduct {
  card: ProductCard;
  widthMm: number;
  lengthMm: number;
  /** True when an approved photo texture exists (the real product); false for an illustration. */
  photo: boolean;
  /** Surfaces the product is meant for, when known (from the approved texture). */
  surfaces: ('floor' | 'wall')[] | null;
}

const validMm = (n: number) => Number.isFinite(n) && n >= 50 && n <= 3000;

export function toVizProduct(card: ProductCard): VizProduct | null {
  const v = card.visualizer;
  if (v && v.faces.length > 0 && validMm(v.widthMm) && validMm(v.lengthMm)) {
    return { card, widthMm: v.widthMm, lengthMm: v.lengthMm, photo: true, surfaces: v.surfaces };
  }
  const s = parseTileSize(card.size);
  if (!s || !validMm(s.w) || !validMm(s.l)) return null;
  return { card, widthMm: s.w, lengthMm: s.l, photo: false, surfaces: null };
}

export const surfaceKind = (id: SurfaceId): 'floor' | 'wall' => (id === 'floor' ? 'floor' : 'wall');

/** True when a product may go on a surface (unknown suitability is allowed). */
export const suits = (p: VizProduct, id: SurfaceId) => !p.surfaces || p.surfaces.includes(surfaceKind(id));

export function quantityProduct(p: VizProduct): QuantityProduct {
  return {
    id: p.card.id,
    widthMm: p.widthMm,
    lengthMm: p.lengthMm,
    coveragePerBoxSqft: p.card.coveragePerBoxSqft,
    pricePerBox: p.card.pricePerBox,
  };
}

export function lookFor(
  design: RoomDesign,
  id: SurfaceId,
  product: VizProduct | undefined,
): SurfaceLook | null {
  const s = design.surfaces[id];
  if (!s.productId || !product) return null;
  const v = product.card.visualizer;
  const photo = product.photo && v;
  return {
    source: photo
      ? {
          kind: 'photo',
          key: `photo:${product.card.id}:${v.assetId}`,
          urls: v.faces.map((f) => f.url),
          widthMm: product.widthMm,
          lengthMm: product.lengthMm,
        }
      : {
          kind: 'illustration',
          key: `illustration:${product.card.id}:${product.widthMm}x${product.lengthMm}`,
          swatch: product.card.swatch,
          widthMm: product.widthMm,
          lengthMm: product.lengthMm,
        },
    layout: {
      widthMm: product.widthMm,
      lengthMm: product.lengthMm,
      groutMm: s.groutMm,
      pattern: s.pattern,
      orientation: s.orientation,
      offsetU: s.offsetU,
      offsetV: s.offsetV,
      faceCount: photo ? v.faces.length : 3,
      randomRotation: s.randomRotation && (photo ? v.allowRotation : true),
    },
    roughness: roughnessFor(photo ? v.finish : null, photo ? v.roughness : null),
    groutColour: s.groutColour,
    tiledHeightMm: wallOf(id) === null ? null : s.tiledHeightMm,
  };
}

export function looksFor(design: RoomDesign, productOf: (id: string) => VizProduct | undefined) {
  return Object.fromEntries(
    SURFACE_IDS.map((id) => {
      const pid = design.surfaces[id].productId;
      return [id, lookFor(design, id, pid ? productOf(pid) : undefined)];
    }),
  ) as Record<SurfaceId, SurfaceLook | null>;
}
