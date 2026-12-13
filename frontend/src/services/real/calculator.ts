import { BackendTileAdvice, BackendTileCalc } from './schemas';
import { realApi } from './http';

export interface TileCalcRequest {
  /** Net area to tile, square feet (deductions already taken off). */
  areaSqft: number;
  /** Coverage of one box, square feet. */
  sqftPerBox: number;
  wastagePercent: number;
  tilesPerBox: number;
}

export const ROOM_TYPES = [
  'bathroom',
  'kitchen',
  'bedroom',
  'living_room',
  'balcony',
  'outdoor',
  'commercial',
] as const;
export type RoomType = (typeof ROOM_TYPES)[number];
export const SURFACES = ['floor', 'wall'] as const;
export type Surface = (typeof SURFACES)[number];

export interface TileAdviceRequest extends TileCalcRequest {
  roomType: RoomType;
  surface: Surface;
  language: 'en' | 'bn';
}

export const realCalculator = {
  /** POST /api/calculator/tiles. Public: no token needed. */
  tiles: (req: TileCalcRequest) =>
    realApi('/calculator/tiles', BackendTileCalc, { method: 'POST', body: req, auth: false }),
  /**
   * POST /api/calculator/advice. Needs a signed-in user (Bearer token) and is limited to 10 requests per user per
   * hour (429 → RATE_LIMITED). When Gemini is not configured or fails, the backend still answers 200 with
   * `advice: null` and an `adviceError` text.
   */
  advice: (req: TileAdviceRequest) =>
    realApi('/calculator/advice', BackendTileAdvice, { method: 'POST', body: req, auth: true }),
};
