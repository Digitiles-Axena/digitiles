import { describe, expect, it } from 'vitest';
import { availableBoxes, reserveLot, selectLot, totalStock } from '@/domain/lots';
import { computeTotals, contentHash, lowestTotalIndex } from '@/domain/totals';

const lots = [
  {
    id: 'a',
    lotNo: 'L-1',
    shadeCode: 'S1',
    caliber: 'C1',
    boxes: 50,
    reserved: 10,
    receivedAt: '2026-01-01',
  },
  { id: 'b', lotNo: 'L-2', shadeCode: 'S2', caliber: 'C1', boxes: 30, receivedAt: '2026-02-01' },
  {
    id: 'c',
    lotNo: 'L-3',
    shadeCode: 'S3',
    caliber: 'C2',
    boxes: 100,
    reserved: 0,
    receivedAt: '2026-03-01',
  },
];

describe('single-lot reservation', () => {
  it('counts available boxes net of reservations', () => {
    expect(availableBoxes(lots[0])).toBe(40);
    expect(totalStock(lots)).toBe(170);
  });
  it('picks the tightest single lot that covers the whole quantity', () => {
    const r = selectLot(lots, 35);
    expect(r.ok && r.lot.id).toBe('a');
  });
  it('never splits an order across lots', () => {
    const r = selectLot(lots, 120); // 170 in total, but no single lot has 120
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe('NO_SINGLE_LOT');
      expect(r.largestAvailable).toBe(100);
    }
  });
  it('rejects non-integer quantities', () => {
    expect(() => selectLot(lots, 1.5)).toThrow(RangeError);
    expect(() => selectLot(lots, 0)).toThrow(RangeError);
  });
  it('reserves immutably and refuses over-reservation', () => {
    const next = reserveLot(lots, 'b', 30);
    expect(next.find((l) => l.id === 'b')!.reserved).toBe(30);
    expect(lots[1]).not.toHaveProperty('reserved');
    expect(() => reserveLot(next, 'b', 1)).toThrow('LOT_UNAVAILABLE');
  });
});

describe('quotation totals', () => {
  it('applies discount before VAT and keeps delivery separate', () => {
    const t = computeTotals({
      lines: [{ boxes: 10, unitPrice: 16_500 }],
      discount: 5_000,
      deliveryCharge: 1_200,
      vatRateBps: 1500,
    });
    expect(t.subtotal).toBe(165_000);
    expect(t.vat).toBe(Math.round(160_000 * 0.15));
    expect(t.total).toBe(160_000 + 24_000 + 1_200);
  });
  it('caps the discount at the subtotal and ignores negatives', () => {
    expect(
      computeTotals({
        lines: [{ boxes: 1, unitPrice: 100 }],
        discount: 999,
        deliveryCharge: -5,
        vatRateBps: 0,
      }).total,
    ).toBe(0);
  });
  it('rejects fractional paisa and boxes', () => {
    expect(() =>
      computeTotals({ lines: [{ boxes: 1, unitPrice: 1.5 }], discount: 0, deliveryCharge: 0, vatRateBps: 0 }),
    ).toThrow();
    expect(() =>
      computeTotals({ lines: [{ boxes: 0, unitPrice: 1 }], discount: 0, deliveryCharge: 0, vatRateBps: 0 }),
    ).toThrow();
  });
  it('flags the lowest total without dropping others', () => {
    expect(lowestTotalIndex([{ total: 5 }, { total: 3 }, { total: 4 }])).toBe(1);
    expect(lowestTotalIndex([])).toBe(-1);
  });
  it('hashes snapshots deterministically regardless of key order', () => {
    expect(contentHash({ a: 1, b: [1, 2] })).toBe(contentHash({ b: [1, 2], a: 1 }));
    expect(contentHash({ a: 1 })).not.toBe(contentHash({ a: 2 }));
    expect(contentHash({ a: 1 })).toMatch(/^[0-9a-f]{16}$/);
  });
});
