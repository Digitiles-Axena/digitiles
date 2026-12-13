import { describe, expect, it } from 'vitest';
import { decodeDepth } from '@/components/visualizer/detect/depth';

/** Packs as the server does (backend/src/services/segmenter.js packDepth): 16-bit little-endian, base64. */
const pack = (values: number[]) => {
  const bytes = values.flatMap((v) => [v & 0xff, v >> 8]);
  return btoa(String.fromCharCode(...bytes));
};

describe('decodeDepth', () => {
  it('reads the server format row by row', () => {
    const d = decodeDepth(3, 2, pack([0, 1, 256, 65535, 300, 7]));
    expect([d.width, d.height]).toEqual([3, 2]);
    expect(Array.from(d.data)).toEqual([0, 1, 256, 65535, 300, 7]);
  });

  it('refuses a map whose size does not match', () => {
    expect(() => decodeDepth(2, 2, pack([1, 2, 3]))).toThrow();
  });
});
