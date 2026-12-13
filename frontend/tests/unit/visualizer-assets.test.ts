import { describe, expect, it } from 'vitest';
import { applyHomography, faceOutputSize, isConvexQuad, solveHomography, type Pt } from '@/domain/homography';
import { aspectMatches, sameSize, suggestedSize } from '@/domain/visualizer-assets';

const close = (a: Pt, b: Pt, eps = 1e-6) => expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(eps);

describe('homography', () => {
  it('maps the four source corners onto the destination corners', () => {
    const src: Pt[] = [
      [102, 87],
      [640, 120],
      [700, 610],
      [60, 580],
    ];
    const dst: Pt[] = [
      [0, 0],
      [1024, 0],
      [1024, 1024],
      [0, 1024],
    ];
    const H = solveHomography(src, dst)!;
    src.forEach((p, i) => close(applyHomography(H, p), dst[i]!));
  });

  it('round-trips an interior point through H and its reverse solve', () => {
    const a: Pt[] = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    const b: Pt[] = [
      [3, 2],
      [14, 1],
      [13, 12],
      [2, 9],
    ];
    const H = solveHomography(a, b)!;
    const R = solveHomography(b, a)!;
    close(applyHomography(R, applyHomography(H, [4, 7])), [4, 7]);
  });

  it('returns null for degenerate input', () => {
    const line: Pt[] = [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
    ];
    expect(solveHomography(line, line)).toBeNull();
  });

  it('accepts convex quads and refuses crossed ones', () => {
    expect(
      isConvexQuad([
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ]),
    ).toBe(true);
    expect(
      isConvexQuad([
        [0, 0],
        [10, 10],
        [10, 0],
        [0, 10],
      ]),
    ).toBe(false);
  });
});

describe('faceOutputSize', () => {
  it('keeps the tile proportions and the quad orientation', () => {
    const landscape: Pt[] = [
      [0, 0],
      [1100, 0],
      [1100, 550],
      [0, 550],
    ];
    expect(faceOutputSize(landscape, 600, 1200)).toEqual({ width: 1100, height: 550 });
    const portrait: Pt[] = [
      [0, 0],
      [550, 0],
      [550, 1100],
      [0, 1100],
    ];
    expect(faceOutputSize(portrait, 600, 1200)).toEqual({ width: 550, height: 1100 });
  });

  it('caps the short side at 1024 px', () => {
    const big: Pt[] = [
      [0, 0],
      [3000, 0],
      [3000, 3000],
      [0, 3000],
    ];
    expect(faceOutputSize(big, 600, 600)).toEqual({ width: 1024, height: 1024 });
  });
});

describe('asset rules', () => {
  it('matches face proportions to the tile size within 2% in either orientation', () => {
    expect(aspectMatches({ width: 1024, height: 512 }, 600, 1200)).toBe(true);
    expect(aspectMatches({ width: 512, height: 1024 }, 600, 1200)).toBe(true);
    expect(aspectMatches({ width: 1024, height: 1010 }, 600, 600)).toBe(true);
    expect(aspectMatches({ width: 1024, height: 900 }, 600, 600)).toBe(false);
  });

  it('treats rotated sizes as the same tile', () => {
    expect(sameSize({ widthMm: 600, lengthMm: 1200 }, { widthMm: 1200, lengthMm: 600 })).toBe(true);
    expect(sameSize({ widthMm: 600, lengthMm: 600 }, { widthMm: 600, lengthMm: 1200 })).toBe(false);
  });

  it('suggests a size from free text only when it is plausible', () => {
    expect(suggestedSize('600 x 1200 mm')).toEqual({ widthMm: 600, lengthMm: 1200 });
    expect(suggestedSize('24x24 inch')).toBeNull();
    expect(suggestedSize(null)).toBeNull();
  });
});
