/** Dealer demand intelligence (Section 12). Rules, not a model — the inputs are always shown. */
export type Risk = 'low' | 'medium' | 'high';
export interface RiskThresholds {
  /** high when cover < lead × high */ high: number;
  /** medium when cover < lead × medium */ medium: number;
}
export const DEFAULT_THRESHOLDS: RiskThresholds = { high: 1, medium: 2 };

/** boxes sold per day over the trailing `window` days (daily is oldest → newest). */
export function velocity(daily: number[], window: 30 | 90): number {
  const slice = daily.slice(-window);
  if (!slice.length) return 0;
  return slice.reduce((s, n) => s + n, 0) / window;
}

export function daysOfCover(stockBoxes: number, v: number): number {
  if (v <= 0) return Infinity;
  return stockBoxes / v;
}

export function stockoutRisk(
  cover: number,
  leadTimeDays: number,
  t: RiskThresholds = DEFAULT_THRESHOLDS,
): Risk {
  if (cover < leadTimeDays * t.high) return 'high';
  if (cover < leadTimeDays * t.medium) return 'medium';
  return 'low';
}

/** Boxes to order now so that, after the lead time, stock covers `targetCoverDays`. */
export function reorderSuggestion(
  stockBoxes: number,
  v: number,
  leadTimeDays: number,
  targetCoverDays: number,
): number {
  const needed = v * (leadTimeDays + targetCoverDays) - stockBoxes;
  return Math.max(0, Math.ceil(needed));
}

export function demandRow(
  input: { stockBoxes: number; daily: number[]; leadTimeDays: number },
  targetCoverDays = 30,
  t = DEFAULT_THRESHOLDS,
) {
  const v30 = velocity(input.daily, 30);
  const v90 = velocity(input.daily, 90);
  const cover = daysOfCover(input.stockBoxes, v30);
  return {
    v30,
    v90,
    cover,
    risk: stockoutRisk(cover, input.leadTimeDays, t),
    reorder: reorderSuggestion(input.stockBoxes, v30, input.leadTimeDays, targetCoverDays),
  };
}

/** Market-wide figures are anonymised: suppress any cohort below the minimum size. */
export const MIN_COHORT = 5;
export function anonymise<T>(cohort: T[], fn: (c: T[]) => number): number | null {
  return cohort.length < MIN_COHORT ? null : fn(cohort);
}
