import { isReal } from './real/config';
import { realCalculator, type TileAdviceRequest, type TileCalcRequest } from './real/calculator';
import type { BackendTileAdvice, BackendTileCalc } from './real/schemas';

export type { TileAdviceRequest, TileCalcRequest };
export { ROOM_TYPES, SURFACES, type RoomType, type Surface } from './real/calculator';

export const calculatorService = {
  /** True when the calculator is switched to the live backend (NEXT_PUBLIC_REAL_API_URL set). */
  live: () => isReal('calculator'),
  /**
   * AI advice needs the backend's token, so the sign-in must be live too. With `auth` on mocks the user has no
   * backend token and every advice call would answer 401.
   */
  adviceLive: () => isReal('calculator') && isReal('auth'),
  /** Server-side box count. Only call when `live()` is true. */
  tiles: (req: TileCalcRequest): Promise<BackendTileCalc> => realCalculator.tiles(req),
  /** AI installation advice. Only call when `adviceLive()` is true and the user is signed in. */
  advice: (req: TileAdviceRequest): Promise<BackendTileAdvice> => realCalculator.advice(req),
};
