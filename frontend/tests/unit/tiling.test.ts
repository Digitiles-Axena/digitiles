import { describe, expect, it } from 'vitest';
import {
  TILE_PATTERNS,
  cellAt,
  faceUv,
  patternsFor,
  tileAt,
  tileHash,
  toPatternSpace,
  wastageClass,
  type TileLayout,
  type TilePattern,
} from '@/domain/tiling';
import {
  defaultDesign,
  openingProblems,
  surfaceQuantities,
  tiledAreaM2,
  validOpenings,
  type RoomDesign,
} from '@/domain/room';
import { calculate, defaultWastage } from '@/domain/calculator';

const layout = (over: Partial<TileLayout> = {}): TileLayout => ({
  widthMm: 600,
  lengthMm: 600,
  groutMm: 2,
  pattern: 'straight',
  orientation: 0,
  offsetU: 0,
  offsetV: 0,
  faceCount: 4,
  randomRotation: true,
  ...over,
});

// Deterministic pseudo-random points.
function* points(n: number, span = 5000) {
  let s = 12345;
  const r = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296) * 2 - 1;
  for (let i = 0; i < n; i++) yield [r() * span, r() * span] as const;
}

const inside = (x: number, y: number, c: { x0: number; y0: number; w: number; h: number }) =>
  x >= c.x0 && x < c.x0 + c.w && y >= c.y0 && y < c.y0 + c.h;

describe('tile patterns', () => {
  it('herringbone pitch cells cover the plane exactly once', () => {
    for (const [w, l, g] of [
      [100, 200, 0],
      [300, 600, 2],
      [200, 1200, 3],
      [150, 900, 2],
      [100, 1200, 1.5],
    ] as const) {
      const lay = layout({ widthMm: w, lengthMm: l, groutMm: g, pattern: 'herringbone' });
      const S = w + g;
      const L = l + g;
      for (const [x, y] of points(1500)) {
        const c = cellAt(lay, x, y);
        // A real tile cell (the fallback is empty), containing the point.
        expect(c.w * c.h).toBe(S * L);
        expect(inside(x, y, c)).toBe(true);
        // No other cell in a wide neighbourhood contains the point.
        let count = 0;
        const sf = Math.floor((x + y) / (2 * S));
        const rf = Math.floor((x - y) / (2 * L));
        const span = Math.ceil(L / S) + 3;
        for (let s = sf - span; s <= sf + span; s++)
          for (let r = rf - 3; r <= rf + 3; r++) {
            const hx = s * S + r * L;
            const hy = s * S - r * L;
            if (inside(x, y, { x0: hx, y0: hy, w: L, h: S })) count++;
            if (inside(x, y, { x0: hx + L, y0: hy + S - L, w: S, h: L })) count++;
          }
        expect(count).toBe(1);
      }
    }
  });

  it('every pattern finds a cell that contains the point', () => {
    for (const pattern of TILE_PATTERNS) {
      const lay = layout({ pattern, widthMm: 200, lengthMm: 600 });
      for (const [u, v] of points(200)) {
        const [x, y] = toPatternSpace(lay, u, v);
        const c = cellAt(lay, x, y);
        expect(c.w, pattern).toBeGreaterThan(0);
        expect(inside(x, y, c), pattern).toBe(true);
      }
    }
  });

  it('puts the grout evenly around each tile, so edge distance is −grout/2 on every cell border', () => {
    const lay = layout({ groutMm: 4, randomRotation: false });
    expect(tileAt(lay, 0, 300).edgeMm).toBeCloseTo(-2);
    expect(tileAt(lay, 2, 300).edgeMm).toBeCloseTo(0);
    expect(tileAt(lay, 302, 302).edgeMm).toBeCloseTo(300);
    // Just either side of a cell border: the same distance into the grout.
    expect(tileAt(lay, 604 - 1e-6, 300).edgeMm).toBeCloseTo(-2);
    expect(tileAt(lay, 604 + 1e-6, 300).edgeMm).toBeCloseTo(-2);
  });

  it('shifts brick rows by a half or a third of a tile', () => {
    const half = layout({ pattern: 'brick-half', widthMm: 300, lengthMm: 600, groutMm: 0 });
    expect(cellAt(half, 10, 10).x0).toBe(0);
    expect(cellAt(half, 310, 310).x0).toBe(300);
    const third = layout({ pattern: 'brick-third', widthMm: 300, lengthMm: 600, groutMm: 0 });
    expect(cellAt(third, 210, 310).x0).toBe(200);
    expect(cellAt(third, 410, 610).x0).toBe(400);
    expect(cellAt(third, 10, 910).x0).toBe(0);
  });

  it('runs the long side along u, or along v when turned 90°', () => {
    const flat = layout({ widthMm: 300, lengthMm: 600, randomRotation: false, groutMm: 0 });
    expect(tileAt(flat, 450, 10).along).toBeCloseTo(0.75);
    const upright = { ...flat, orientation: 90 as const };
    expect(tileAt(upright, 10, 450).along).toBeCloseTo(0.75);
  });

  it('never mirrors a face image, in any pattern, tile or random turn', () => {
    const d = 0.5;
    for (const pattern of TILE_PATTERNS) {
      for (const size of [
        [600, 600],
        [200, 1200],
      ] as const) {
        for (const longIsX of [true, false]) {
          const lay = layout({ pattern, widthMm: size[0], lengthMm: size[1], groutMm: 3 });
          for (const [u, v] of points(150, 3000)) {
            const h = tileAt(lay, u, v);
            const hu = tileAt(lay, u + d, v);
            const hv = tileAt(lay, u, v + d);
            if (h.edgeMm < 2 || hu.id.join() !== h.id.join() || hv.id.join() !== h.id.join()) continue;
            // Image coordinates with y up, so a positive Jacobian means "not mirrored".
            const img = (x: typeof h) => {
              const [tx, ty] = faceUv(x, longIsX);
              return [tx, 1 - ty];
            };
            const [a, b] = img(h);
            const [au, bu] = img(hu);
            const [av, bv] = img(hv);
            const det = (au - a) * (bv - b) - (av - a) * (bu - b);
            expect(det, `${pattern} ${size} ${longIsX}`).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it('picks faces and turns from a stable hash, within range', () => {
    const lay = layout({ faceCount: 3 });
    const seen = new Set<number>();
    const turns = new Set<number>();
    for (const [u, v] of points(300)) {
      const h = tileAt(lay, u, v);
      expect(h).toEqual(tileAt(lay, u, v));
      seen.add(h.face);
      turns.add(h.turns);
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
    expect([...turns].sort()).toEqual([0, 1, 2, 3]);
    // Rectangles only turn half way, and not at all when rotation is off.
    const rect = layout({ widthMm: 300, lengthMm: 600 });
    for (const [u, v] of points(100)) expect([0, 2]).toContain(tileAt(rect, u, v).turns);
    for (const [u, v] of points(50)) expect(tileAt({ ...lay, randomRotation: false }, u, v).turns).toBe(0);
    expect(tileHash(-1, 2, 0, 7)).toBe(tileHash(-1, 2, 0, 7));
    expect(tileHash(-1, 2, 0, 7)).not.toBe(tileHash(1, 2, 0, 7));
  });

  it('offers herringbone only for planks and maps patterns to the calculator wastage', () => {
    expect(patternsFor(600, 600)).not.toContain('herringbone');
    expect(patternsFor(200, 1200)).toContain('herringbone');
    const classes = Object.fromEntries(TILE_PATTERNS.map((p) => [p, wastageClass(p as TilePattern)]));
    expect(classes).toEqual({
      straight: 'straight',
      'brick-half': 'offset',
      'brick-third': 'offset',
      diagonal: 'diagonal',
      herringbone: 'herringbone',
    });
  });
});

describe('room model', () => {
  const design = (): RoomDesign => {
    const d = defaultDesign('bathroom', 'f1', 'w1');
    d.room = { ...d.room, lengthMm: 3000, widthMm: 2000, heightMm: 2800 };
    d.room.openings = [
      { id: 'd', kind: 'door', wall: 2, offsetMm: 500, widthMm: 800, heightMm: 2000, sillMm: 0 },
      { id: 'w', kind: 'window', wall: 0, offsetMm: 1000, widthMm: 1000, heightMm: 1000, sillMm: 1200 },
    ];
    return d;
  };

  it('computes tiled areas minus openings, up to the tiled height', () => {
    const d = design();
    expect(tiledAreaM2(d, 'floor')).toBeCloseTo(6);
    expect(tiledAreaM2(d, 'wall-1')).toBeCloseTo(2 * 2.8);
    expect(tiledAreaM2(d, 'wall-2')).toBeCloseTo(3 * 2.8 - 0.8 * 2);
    expect(tiledAreaM2(d, 'wall-0')).toBeCloseTo(3 * 2.8 - 1);
    // Dado at 1.5 m: only the part of the window below 1.5 m is deducted.
    d.surfaces['wall-0'] = { ...d.surfaces['wall-0'], tiledHeightMm: 1500 };
    expect(tiledAreaM2(d, 'wall-0')).toBeCloseTo(3 * 1.5 - 1 * 0.3);
    // A painted wall has no tiled area.
    d.surfaces['wall-3'] = { ...d.surfaces['wall-3'], productId: null };
    expect(tiledAreaM2(d, 'wall-3')).toBe(0);
  });

  it('rejects openings that leave the wall or overlap, and ignores them in the maths', () => {
    const d = design();
    const bad = {
      id: 'x',
      kind: 'window' as const,
      wall: 0 as const,
      offsetMm: 1500,
      widthMm: 900,
      heightMm: 900,
      sillMm: 1000,
    };
    expect(openingProblems({ ...d.room, openings: [...d.room.openings, bad] }, bad)).toContain(
      'openingOverlap',
    );
    expect(openingProblems(d.room, { ...bad, offsetMm: 2500 })).toContain('openingOutsideWall');
    expect(openingProblems(d.room, { ...bad, offsetMm: 0, sillMm: 2000 })).toContain('openingTooHigh');
    expect(openingProblems(d.room, { ...bad, offsetMm: 0, sillMm: 0 })).toContain('windowTooLow');
    const room = { ...d.room, openings: [...d.room.openings, bad] };
    expect(validOpenings(room).map((o) => o.id)).toEqual(['d']);
  });

  it('gives boxes per surface from the shared calculator, with pattern wastage', () => {
    const d = design();
    d.surfaces.floor = { ...d.surfaces.floor, pattern: 'diagonal' };
    const products = {
      f1: { id: 'f1', widthMm: 600, lengthMm: 600, coveragePerBoxSqft: 15.5, pricePerBox: 150000 },
      w1: { id: 'w1', widthMm: 300, lengthMm: 600, coveragePerBoxSqft: 15.5, pricePerBox: 90000 },
    };
    const q = surfaceQuantities(d, (id) => products[id as keyof typeof products]);
    expect(q.map((x) => x.surface)).toEqual(['floor', 'wall-0', 'wall-1', 'wall-2', 'wall-3']);
    const floor = q[0];
    const areaSqft = 6 * ((1000 * 1000) / (304.8 * 304.8));
    const expected = calculate({
      unit: 'ft',
      length: areaSqft,
      width: 1,
      deductions: 0,
      tileWidthMm: 600,
      tileLengthMm: 600,
      piecesPerBox: Math.round(15.5 / (600 / 304.8) ** 2),
      wastagePct: defaultWastage('diagonal'),
    });
    expect(floor.boxes).toBe(expected.boxes);
    expect(floor.wastagePct).toBe(defaultWastage('diagonal'));
    expect(floor.cost).toBe(expected.boxes * 150000);
  });
});
