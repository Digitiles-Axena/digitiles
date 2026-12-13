/** Pure helpers for visualizer suggestions: what to ask for, the areas to send, and applying the result. */
import {
  M2_TO_SQFT,
  SURFACE_IDS,
  WALLS,
  fitSurface,
  tiledAreaM2,
  wallSurface,
  type RoomDesign,
  type RoomType,
  type SurfaceId,
} from '@/domain/room';
import type { VizProduct } from '../room/viz-products';

type Kind = 'floor' | 'wall';
export type SuggestionPicks = Partial<Record<Kind, VizProduct>>;

/**
 * Puts suggested products on a design: the floor product on the floor, the wall product on `wallIds`.
 * Pattern and grout are kept when the new tile allows them; offsets start again from the corner.
 */
export function applyPicks(design: RoomDesign, picks: SuggestionPicks, wallIds: SurfaceId[]): RoomDesign {
  const surfaces = { ...design.surfaces };
  const put = (id: SurfaceId, p: VizProduct) => {
    surfaces[id] = fitSurface(
      { ...surfaces[id], productId: p.card.id, offsetU: 0, offsetV: 0 },
      p.widthMm,
      p.lengthMm,
    );
  };
  if (picks.floor) put('floor', picks.floor);
  if (picks.wall) for (const id of wallIds) put(id, picks.wall);
  return { ...design, surfaces };
}

/** Surfaces to ask for first: walls too in rooms whose walls are usually tiled. */
export const suggestedSurfaces = (type: RoomType): Kind[] =>
  type === 'bathroom' || type === 'kitchen' ? ['floor', 'wall'] : ['floor'];

/** Floor area and total wall area of a 3D room in sq.ft, as if every surface were tiled (openings left out). */
export function roomAreasSqft(design: RoomDesign): Record<Kind, number> {
  const tiled: RoomDesign = {
    ...design,
    surfaces: Object.fromEntries(
      SURFACE_IDS.map((id) => [
        id,
        { ...design.surfaces[id], productId: design.surfaces[id].productId ?? '-' },
      ]),
    ) as RoomDesign['surfaces'],
  };
  const wall = WALLS.reduce<number>((sum, w) => sum + tiledAreaM2(tiled, wallSurface(w)), 0);
  return { floor: tiledAreaM2(tiled, 'floor') * M2_TO_SQFT, wall: wall * M2_TO_SQFT };
}
