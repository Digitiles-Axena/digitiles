import { describe, expect, it } from 'vitest';
import {
  calculate,
  defaultWastage,
  estimateBudget,
  parseTileSize,
  WASTAGE_RANGES,
} from '@/domain/calculator';

describe('tile calculator', () => {
  it('computes tiles and boxes with wastage (worked example)', () => {
    // 10 ft × 10 ft = 100 sq ft; 600×600 mm ≈ 3.875 sq ft; 5% wastage → 105 sq ft → 28 tiles → 7 boxes of 4
    const r = calculate({
      unit: 'ft',
      length: 10,
      width: 10,
      deductions: 0,
      tileWidthMm: 600,
      tileLengthMm: 600,
      piecesPerBox: 4,
      wastagePct: 5,
    });
    expect(r.netAreaSqft).toBe(100);
    expect(r.areaWithWastageSqft).toBe(105);
    expect(r.tiles).toBe(28);
    expect(r.boxes).toBe(7);
    expect(r.spareTiles).toBe(0);
  });
  it('rounds boxes up and reports spare tiles', () => {
    const r = calculate({
      unit: 'ft',
      length: 12,
      width: 10,
      deductions: 0,
      tileWidthMm: 600,
      tileLengthMm: 600,
      piecesPerBox: 4,
      wastagePct: 7,
    });
    expect(r.boxes).toBe(Math.ceil(r.tiles / 4));
    expect(r.spareTiles).toBe(r.boxes * 4 - r.tiles);
  });
  it('converts metres and subtracts deductions', () => {
    const m = calculate({
      unit: 'm',
      length: 3,
      width: 3,
      deductions: 1,
      tileWidthMm: 300,
      tileLengthMm: 300,
      piecesPerBox: 10,
      wastagePct: 0,
    });
    expect(m.netAreaSqft).toBeCloseTo(8 * 10.7639, 1);
  });
  it('does not overshoot on floating error', () => {
    // exactly 100 tiles of 1 sq ft
    const r = calculate({
      unit: 'ft',
      length: 10,
      width: 10,
      deductions: 0,
      tileWidthMm: 304.8,
      tileLengthMm: 304.8,
      piecesPerBox: 10,
      wastagePct: 0,
    });
    expect(r.tiles).toBe(100);
    expect(r.boxes).toBe(10);
  });
  it('rejects invalid dimensions', () => {
    expect(() =>
      calculate({
        unit: 'ft',
        length: 0,
        width: 10,
        deductions: 0,
        tileWidthMm: 600,
        tileLengthMm: 600,
        piecesPerBox: 4,
        wastagePct: 5,
      }),
    ).toThrow(RangeError);
    expect(() =>
      calculate({
        unit: 'ft',
        length: 5,
        width: 10,
        deductions: 0,
        tileWidthMm: 600,
        tileLengthMm: 600,
        piecesPerBox: 0,
        wastagePct: 5,
      }),
    ).toThrow(RangeError);
  });
  it('uses wastage defaults inside the configured ranges', () => {
    for (const p of Object.keys(WASTAGE_RANGES) as (keyof typeof WASTAGE_RANGES)[]) {
      const d = defaultWastage(p);
      expect(d).toBeGreaterThanOrEqual(WASTAGE_RANGES[p][0]);
      expect(d).toBeLessThanOrEqual(WASTAGE_RANGES[p][1]);
    }
  });
  it('estimates a budget with VAT in paisa', () => {
    const b = estimateBudget({ boxes: 7, pricePerBoxPaisa: 165_00, areaSqft: 100, vatRateBps: 1500 });
    expect(b.tileCost).toBe(7 * 16500);
    expect(b.adhesiveBags).toBe(3);
    expect(b.groutKg).toBe(2);
    expect(b.vat).toBe(Math.round(b.subtotal * 0.15));
    expect(b.total).toBe(b.subtotal + b.vat);
  });
  it('parses tile sizes', () => {
    expect(parseTileSize('600×600 mm')).toEqual({ w: 600, l: 600 });
    expect(parseTileSize('300 x 600')).toEqual({ w: 300, l: 600 });
    expect(parseTileSize('n/a')).toBeNull();
  });
});

describe('server request helpers', () => {
  it('netAreaSqft and coverage per box agree with calculate() and the backend formula', async () => {
    const { netAreaSqft, tileAreaSqftOf } = await import('@/domain/calculator');
    const input = {
      unit: 'ft' as const,
      length: 20,
      width: 25,
      deductions: 10,
      tileWidthMm: 600,
      tileLengthMm: 600,
      piecesPerBox: 4,
      wastagePct: 6,
    };
    const local = calculate(input);
    const area = netAreaSqft(input);
    const sqftPerBox = tileAreaSqftOf(input) * input.piecesPerBox;
    // same maths as backend/src/controllers/calculatorController.js
    const serverBoxes = Math.ceil((area * (1 + input.wastagePct / 100)) / sqftPerBox);
    expect(serverBoxes).toBe(local.boxes);
  });
});
