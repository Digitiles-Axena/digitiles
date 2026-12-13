/**
 * Face images for the tile material, packed into one array texture (one layer per face, same size, mipmapped).
 *
 * - `photo`: the product's approved texture (real tile faces from R2, or the mock file store).
 * - `illustration`: drawn from the product's colour swatch when no texture exists yet. The UI must label it as an
 *   illustration; it is never presented as the real product.
 */
import * as THREE from 'three';
import type { Swatch } from '@/contracts';
import { paintIllustration } from './illustration';

export type FaceSource =
  | { kind: 'photo'; key: string; urls: string[]; widthMm: number; lengthMm: number }
  | { kind: 'illustration'; key: string; swatch: Swatch; widthMm: number; lengthMm: number };

export interface FaceTexture {
  texture: THREE.DataArrayTexture;
  imageLongIsX: boolean;
}

/** Longest side of a face layer in pixels. 1024 keeps eight faces near 32 MB of GPU memory. */
export const FACE_LAYER_LONG = 1024;
const ILLUSTRATION_FACES = 3;

function canvas(w: number, h: number): HTMLCanvasElement | OffscreenCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
const ctx2d = (c: HTMLCanvasElement | OffscreenCanvas) =>
  c.getContext('2d', { willReadFrequently: true }) as
    CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function layerSize(widthMm: number, lengthMm: number, longIsX: boolean) {
  const ratio = Math.min(widthMm, lengthMm) / Math.max(widthMm, lengthMm);
  const long = FACE_LAYER_LONG;
  const short = Math.max(16, Math.round(long * ratio));
  return longIsX ? { w: long, h: short } : { w: short, h: long };
}

function pack(layers: Uint8ClampedArray[], w: number, h: number): THREE.DataArrayTexture {
  const data = new Uint8Array(w * h * 4 * layers.length);
  layers.forEach((l, i) => data.set(l, i * w * h * 4));
  const t = new THREE.DataArrayTexture(data, w, h, layers.length);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

async function loadBitmap(url: string): Promise<ImageBitmap> {
  // fetch (not <img>) so mock-mode files go through the mock API, and the bitmap is never "tainted".
  const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!res.ok) throw new Error(`Face image ${res.status}`);
  return createImageBitmap(await res.blob());
}

async function photoFaces(src: Extract<FaceSource, { kind: 'photo' }>): Promise<FaceTexture> {
  const bitmaps = await Promise.all(src.urls.map(loadBitmap));
  try {
    const first = bitmaps[0];
    const longIsX = first.width >= first.height;
    const { w, h } = layerSize(src.widthMm, src.lengthMm, longIsX);
    const c = canvas(w, h);
    const g = ctx2d(c);
    g.imageSmoothingQuality = 'high';
    const layers = bitmaps.map((b) => {
      g.save();
      g.clearRect(0, 0, w, h);
      // A face stored the other way round (portrait among landscape) is turned to match, never stretched.
      if (b.width >= b.height !== longIsX) {
        g.translate(w, 0);
        g.rotate(Math.PI / 2);
        g.drawImage(b, 0, 0, h, w);
      } else {
        g.drawImage(b, 0, 0, w, h);
      }
      g.restore();
      return new Uint8ClampedArray(g.getImageData(0, 0, w, h).data);
    });
    return { texture: pack(layers, w, h), imageLongIsX: longIsX };
  } finally {
    bitmaps.forEach((b) => b.close());
  }
}

/* ---------- Illustrated faces (no photo yet) ---------- */

function illustrationFaces(src: Extract<FaceSource, { kind: 'illustration' }>): FaceTexture {
  const { w, h } = layerSize(src.widthMm, src.lengthMm, true);
  const c = canvas(w, h);
  const g = ctx2d(c);
  const layers: Uint8ClampedArray[] = [];
  for (let i = 0; i < ILLUSTRATION_FACES; i++) {
    paintIllustration(g, src.swatch, `${src.key}#${i}`, w, h);
    layers.push(new Uint8ClampedArray(g.getImageData(0, 0, w, h).data));
  }
  return { texture: pack(layers, w, h), imageLongIsX: true };
}

/** A single neutral layer, shown while faces load. */
export function placeholderFaces(): FaceTexture {
  const px = new Uint8ClampedArray([226, 222, 214, 255]);
  return { texture: pack([px], 1, 1), imageLongIsX: true };
}

export async function buildFaceTexture(src: FaceSource): Promise<FaceTexture> {
  return src.kind === 'photo' ? photoFaces(src) : illustrationFaces(src);
}

/* ---------- Shared cache: surfaces using the same product share one texture ---------- */

interface Entry {
  promise: Promise<FaceTexture>;
  refs: number;
}
const cache = new Map<string, Entry>();

export function acquireFaces(src: FaceSource): { promise: Promise<FaceTexture>; release: () => void } {
  let e = cache.get(src.key);
  if (!e) {
    e = { promise: buildFaceTexture(src), refs: 0 };
    cache.set(src.key, e);
    // A failed load is not cached, so the next attempt retries.
    e.promise.catch(() => cache.delete(src.key));
  }
  e.refs++;
  const entry = e;
  let released = false;
  return {
    promise: entry.promise,
    release: () => {
      if (released) return;
      released = true;
      entry.refs--;
      if (entry.refs > 0) return;
      // Keep it briefly: switching back and forth between products should not reload.
      setTimeout(() => {
        if (entry.refs > 0 || cache.get(src.key) !== entry) return;
        cache.delete(src.key);
        entry.promise.then((f) => f.texture.dispose()).catch(() => undefined);
      }, 30_000);
    },
  };
}
