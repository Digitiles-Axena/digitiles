import { BackendTileCalc } from './schemas';
import { realApi } from './http';

export interface TileCalcRequest {
  /** Net area to tile, square feet (deductions already taken off). */
  areaSqft: number;
  /** Coverage of one box, square feet. */
  sqftPerBox: number;
  wastagePercent: number;
  tilesPerBox: number;
}

/** POST /api/calculator/tiles. Public: no token needed. */
export const realCalculator = {
  tiles: (req: TileCalcRequest) =>
    realApi('/calculator/tiles', BackendTileCalc, { method: 'POST', body: req, auth: false }),
};
