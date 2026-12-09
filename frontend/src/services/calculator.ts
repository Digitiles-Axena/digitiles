import { isReal } from './real/config';
import { realCalculator, type TileCalcRequest } from './real/calculator';
import type { BackendTileCalc } from './real/schemas';

export type { TileCalcRequest };

export const calculatorService = {
  /** True when the calculator is switched to the live backend (NEXT_PUBLIC_REAL_API_URL set). */
  live: () => isReal('calculator'),
  /** Server-side box count. Only call when `live()` is true. */
  tiles: (req: TileCalcRequest): Promise<BackendTileCalc> => realCalculator.tiles(req),
};
