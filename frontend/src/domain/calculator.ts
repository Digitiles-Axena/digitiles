/**
 * Deterministic tile quantity & budget estimator (Section 6.5).
 * area with wastage = net area × (1 + wastage)
 * tiles = ceil(area with wastage ÷ one tile's area)
 * boxes = ceil(tiles ÷ pieces per box)
 */
export type LayingPattern = 'straight' | 'offset' | 'diagonal' | 'herringbone';

/** Starting defaults (to confirm with dealers): [min, max] percent. Default used = midpoint rounded up. */
export const WASTAGE_RANGES: Record<LayingPattern, [number, number]> = {
  straight: [5, 7],
  offset: [8, 10],
  diagonal: [10, 12],
  herringbone: [12, 15],
};
export const defaultWastage = (p: LayingPattern, ranges = WASTAGE_RANGES) =>
  Math.ceil((ranges[p][0] + ranges[p][1]) / 2);

export const SQFT_PER_SQM = 10.7639;
export const MM_PER_FT = 304.8;

export interface CalcInput {
  unit: 'ft' | 'm';
  length: number;
  width: number;
  /** area to subtract (doors, fixtures), same unit squared */
  deductions: number;
  tileWidthMm: number;
  tileLengthMm: number;
  piecesPerBox: number;
  wastagePct: number;
}

export interface CalcResult {
  netAreaSqft: number;
  areaWithWastageSqft: number;
  tileAreaSqft: number;
  tiles: number;
  boxes: number;
  spareTiles: number;
  coveragePerBoxSqft: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Unrounded net area (sq ft) and one tile's area, shared by calculate() and the server request. */
export function netAreaSqft(input: CalcInput): number {
  const toSqft = input.unit === 'm' ? SQFT_PER_SQM : 1;
  return Math.max(0, input.length * input.width * toSqft - Math.max(0, input.deductions) * toSqft);
}
export const tileAreaSqftOf = (input: Pick<CalcInput, 'tileWidthMm' | 'tileLengthMm'>) =>
  (input.tileWidthMm / MM_PER_FT) * (input.tileLengthMm / MM_PER_FT);

export function calculate(input: CalcInput): CalcResult {
  if (input.length <= 0 || input.width <= 0) throw new RangeError('Dimensions must be positive');
  if (input.tileWidthMm <= 0 || input.tileLengthMm <= 0 || input.piecesPerBox <= 0)
    throw new RangeError('Tile spec must be positive');
  const toSqft = input.unit === 'm' ? SQFT_PER_SQM : 1;
  const gross = input.length * input.width * toSqft;
  const net = Math.max(0, gross - Math.max(0, input.deductions) * toSqft);
  const withWastage = net * (1 + input.wastagePct / 100);
  const tileAreaSqft = (input.tileWidthMm / MM_PER_FT) * (input.tileLengthMm / MM_PER_FT);
  // Tolerance guards against floating error turning 100.0000001 into 101.
  const tiles = Math.ceil(withWastage / tileAreaSqft - 1e-9);
  const boxes = Math.ceil(tiles / input.piecesPerBox - 1e-9);
  return {
    netAreaSqft: round2(net),
    areaWithWastageSqft: round2(withWastage),
    tileAreaSqft: round2(tileAreaSqft),
    tiles,
    boxes,
    spareTiles: boxes * input.piecesPerBox - tiles,
    coveragePerBoxSqft: round2(tileAreaSqft * input.piecesPerBox),
  };
}

export interface BudgetInput {
  boxes: number;
  pricePerBoxPaisa: number;
  areaSqft: number;
  /** adhesive bags per 100 sqft, grout kg per 100 sqft */
  adhesivePerBagPaisa?: number;
  groutPerKgPaisa?: number;
  vatRateBps: number;
}
export interface BudgetResult {
  tileCost: number;
  adhesiveBags: number;
  adhesiveCost: number;
  groutKg: number;
  groutCost: number;
  subtotal: number;
  vat: number;
  total: number;
}
/** An estimate only — never a quotation. Adhesive ≈ 1 bag (20kg) per 40 sqft; grout ≈ 1 kg per 50 sqft. */
export function estimateBudget(b: BudgetInput): BudgetResult {
  const adhesiveBags = Math.ceil(b.areaSqft / 40);
  const groutKg = Math.ceil(b.areaSqft / 50);
  const tileCost = b.boxes * b.pricePerBoxPaisa;
  const adhesiveCost = adhesiveBags * (b.adhesivePerBagPaisa ?? 65000);
  const groutCost = groutKg * (b.groutPerKgPaisa ?? 18000);
  const subtotal = tileCost + adhesiveCost + groutCost;
  const vat = Math.round((subtotal * b.vatRateBps) / 10000);
  return { tileCost, adhesiveBags, adhesiveCost, groutKg, groutCost, subtotal, vat, total: subtotal + vat };
}

/** Parse "600×600 mm" / "600x1200" into mm. */
export function parseTileSize(size: string): { w: number; l: number } | null {
  const m = size.replace(/\s/g, '').match(/(\d+)[x×](\d+)/i);
  return m ? { w: Number(m[1]), l: Number(m[2]) } : null;
}
