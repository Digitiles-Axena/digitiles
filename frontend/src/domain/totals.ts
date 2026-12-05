/** Quotation / cart totals. All integer paisa. The server computes; the client only displays. */
export interface LineLike {
  boxes: number;
  unitPrice: number;
}
export interface TotalsInput {
  lines: LineLike[];
  discount: number;
  deliveryCharge: number;
  vatRateBps: number;
}
export interface Totals {
  subtotal: number;
  discount: number;
  vatRateBps: number;
  vat: number;
  delivery: number;
  total: number;
}

export function computeTotals({ lines, discount, deliveryCharge, vatRateBps }: TotalsInput): Totals {
  for (const l of lines) {
    if (!Number.isInteger(l.boxes) || l.boxes <= 0) throw new RangeError('boxes must be a positive integer');
    if (!Number.isInteger(l.unitPrice) || l.unitPrice < 0)
      throw new RangeError('unitPrice must be integer paisa');
  }
  const subtotal = lines.reduce((s, l) => s + l.boxes * l.unitPrice, 0);
  const d = Math.min(Math.max(0, discount), subtotal);
  // VAT is charged on goods after discount; delivery shown separately.
  const vat = Math.round(((subtotal - d) * vatRateBps) / 10000);
  const delivery = Math.max(0, deliveryCharge);
  return { subtotal, discount: d, vatRateBps, vat, delivery, total: subtotal - d + vat + delivery };
}

/** Index of the lowest total (highlighted, never hiding the rest). */
export function lowestTotalIndex(totals: { total: number }[]): number {
  if (!totals.length) return -1;
  return totals.reduce((best, t, i, arr) => (t.total < arr[best].total ? i : best), 0);
}

/** Deterministic FNV-1a content hash for commercial snapshots (hex, 64-bit via two 32-bit lanes). */
export function contentHash(value: unknown): string {
  const s = stableStringify(value);
  let h1 = 0x811c9dc5,
    h2 = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}
export function stableStringify(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(stableStringify).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`)
    .join(',')}}`;
}
