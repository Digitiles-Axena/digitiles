/**
 * One lot, one shade (Section 1, 7.3). Pick ONE production lot that covers the full quantity.
 * Never mix lots. Preference: the smallest sufficient lot (keeps big lots for big orders), then oldest.
 */
export interface LotLike {
  id: string;
  lotNo: string;
  shadeCode: string;
  caliber: string;
  boxes: number;
  reserved?: number;
  receivedAt: string;
}

export type LotSelection<L extends LotLike> =
  { ok: true; lot: L; available: number } | { ok: false; reason: 'NO_SINGLE_LOT'; largestAvailable: number };

export const availableBoxes = (l: LotLike) => Math.max(0, l.boxes - (l.reserved ?? 0));

export function selectLot<L extends LotLike>(lots: L[], quantity: number): LotSelection<L> {
  if (!Number.isInteger(quantity) || quantity <= 0)
    throw new RangeError('quantity must be a positive integer');
  const candidates = lots
    .filter((l) => availableBoxes(l) >= quantity)
    .sort((a, b) => availableBoxes(a) - availableBoxes(b) || a.receivedAt.localeCompare(b.receivedAt));
  if (!candidates.length) {
    return {
      ok: false,
      reason: 'NO_SINGLE_LOT',
      largestAvailable: lots.reduce((m, l) => Math.max(m, availableBoxes(l)), 0),
    };
  }
  return { ok: true, lot: candidates[0], available: availableBoxes(candidates[0]) };
}

/** Reserve boxes on the chosen lot. Returns a new array (callers commit atomically). */
export function reserveLot<L extends LotLike>(lots: L[], lotId: string, quantity: number): L[] {
  return lots.map((l) => {
    if (l.id !== lotId) return l;
    if (availableBoxes(l) < quantity) throw new Error('LOT_UNAVAILABLE');
    return { ...l, reserved: (l.reserved ?? 0) + quantity };
  });
}

export const totalStock = (lots: LotLike[]) => lots.reduce((s, l) => s + availableBoxes(l), 0);
