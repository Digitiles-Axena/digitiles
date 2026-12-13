/** Rules for visualizer textures, shared by the UI and the mock API (the backend applies the same rules). */
import type { Surface } from '@/contracts/visualizer';
import { parseTileSize } from './calculator';

export const MAX_FACES = 8;
export const MAX_FACE_BYTES = 3 * 1024 * 1024;
export const FACE_TYPES = ['image/webp', 'image/jpeg'] as const;
export const ASPECT_TOLERANCE = 0.02;
export const SURFACES: Surface[] = ['floor', 'wall'];

export const isValidMm = (n: number) => Number.isInteger(n) && n >= 50 && n <= 3000;

/** True when a face's pixel ratio matches the tile's mm ratio (either orientation) within 2%. */
export function aspectMatches(face: { width: number; height: number }, widthMm: number, lengthMm: number) {
  const ratio = face.width / face.height;
  const a = widthMm / lengthMm;
  return [a, 1 / a].some((r) => Math.abs(ratio - r) / r <= ASPECT_TOLERANCE);
}

/** Same tile size regardless of orientation (600 x 1200 equals 1200 x 600). */
export function sameSize(a: { widthMm: number; lengthMm: number }, b: { widthMm: number; lengthMm: number }) {
  const k = (x: { widthMm: number; lengthMm: number }) =>
    [x.widthMm, x.lengthMm].sort((p, q) => p - q).join('x');
  return k(a) === k(b);
}

/** Suggested mm size from a product's free-text size ("600x1200 mm"), or null. The admin confirms it. */
export function suggestedSize(size: string | null | undefined): { widthMm: number; lengthMm: number } | null {
  const s = size ? parseTileSize(size) : null;
  return s && isValidMm(s.w) && isValidMm(s.l) ? { widthMm: s.w, lengthMm: s.l } : null;
}
