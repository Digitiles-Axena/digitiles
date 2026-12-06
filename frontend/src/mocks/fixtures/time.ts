const DAY = 86_400_000;
/** Fixtures are relative to "now" so due dates stay in the future and history in the past. */
export const now = () => Date.now();
export const daysAgo = (n: number, h = 10) =>
  new Date(Math.floor((now() - n * DAY) / DAY) * DAY + h * 3_600_000 - 6 * 3_600_000).toISOString();
export const daysAhead = (n: number) => daysAgo(-n);
/** Seeded PRNG (mulberry32) for deterministic fixture series. */
export function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
