import { describe, expect, it } from 'vitest';
import type { ProductCard } from '@/contracts';
import { defaultDesign } from '@/domain/room';
import { lookFor, looksFor, suits, toVizProduct } from '@/components/visualizer/room/viz-products';
import { roughnessFor } from '@/components/visualizer/engine/finish';

const card = (over: Partial<ProductCard> = {}): ProductCard => ({
  id: 'p1',
  slug: 'p1',
  name: { bn: 'টাইল', en: 'Tile' },
  brand: 'RAK',
  categoryId: 'c-floor',
  size: '600×600 mm',
  pricePerBox: 150000,
  vatRateBps: 0,
  unit: 'box',
  coveragePerBoxSqft: 15.5,
  inStock: true,
  sellerVerified: true,
  sellerName: 'Dealer',
  swatch: { base: '#EEE', accent: '#AAA', pattern: 'marble' },
  rating: 0,
  ...over,
});

const visualizer = {
  assetId: '7',
  widthMm: 300,
  lengthMm: 600,
  thicknessMm: 8,
  surfaces: ['wall' as const],
  finish: 'Glossy',
  roughness: null,
  allowRotation: false,
  faces: [
    { url: 'https://t.example/a.webp', width: 1024, height: 512 },
    { url: 'https://t.example/b.webp', width: 1024, height: 512 },
  ],
};

describe('visualizer products', () => {
  it('uses the approved texture size when there is one, else the size text, else leaves the product out', () => {
    expect(toVizProduct(card({ visualizer }))).toMatchObject({
      widthMm: 300,
      lengthMm: 600,
      photo: true,
      surfaces: ['wall'],
    });
    expect(toVizProduct(card())).toMatchObject({ widthMm: 600, lengthMm: 600, photo: false, surfaces: null });
    expect(toVizProduct(card({ size: '50 kg' }))).toBeNull();
    expect(toVizProduct(card({ size: '5×5 mm' }))).toBeNull();
    // A texture without faces is not a photo.
    expect(toVizProduct(card({ visualizer: { ...visualizer, faces: [] }, size: '300×600 mm' }))?.photo).toBe(
      false,
    );
  });

  it('only allows surfaces the texture is approved for', () => {
    const wallOnly = toVizProduct(card({ visualizer }))!;
    expect(suits(wallOnly, 'wall-2')).toBe(true);
    expect(suits(wallOnly, 'floor')).toBe(false);
    expect(suits(toVizProduct(card())!, 'floor')).toBe(true);
  });

  it('builds a photo look from the texture, honouring its rotation rule and finish', () => {
    const p = toVizProduct(card({ visualizer }))!;
    const d = defaultDesign('bathroom', null, 'p1');
    const look = lookFor(d, 'wall-0', p)!;
    expect(look.source).toEqual({
      kind: 'photo',
      key: 'photo:p1:7',
      urls: ['https://t.example/a.webp', 'https://t.example/b.webp'],
      widthMm: 300,
      lengthMm: 600,
    });
    expect(look.layout).toMatchObject({ faceCount: 2, randomRotation: false, widthMm: 300, lengthMm: 600 });
    expect(look.roughness).toBe(roughnessFor('Glossy'));
    expect(look.tiledHeightMm).toBeNull();
  });

  it('builds a labelled illustration when there is no photo, and nothing for untiled surfaces', () => {
    const p = toVizProduct(card())!;
    const d = defaultDesign('kitchen', 'p1', 'p1');
    const looks = looksFor(d, (id) => (id === 'p1' ? p : undefined));
    expect(looks.floor?.source).toMatchObject({ kind: 'illustration', key: 'illustration:p1:600x600' });
    expect(looks.floor?.layout.randomRotation).toBe(true);
    // Kitchen walls are tiled to 1.2 m by default; the floor never has a tiled height.
    expect(looks['wall-1']?.tiledHeightMm).toBe(1200);
    expect(looks.floor?.tiledHeightMm).toBeNull();
    const painted = defaultDesign('living', 'p1', 'p1');
    expect(looksFor(painted, () => p)['wall-0']).toBeNull();
  });

  it('maps finishes to roughness loosely, with an explicit override winning', () => {
    expect(roughnessFor('Polished')).toBeLessThan(roughnessFor('Glossy'));
    expect(roughnessFor('Glossy')).toBeLessThan(roughnessFor('Matt'));
    expect(roughnessFor('Matt')).toBeLessThan(roughnessFor('Sugar'));
    expect(roughnessFor(null)).toBe(0.45);
    expect(roughnessFor('Glossy', 0.7)).toBe(0.7);
  });
});
