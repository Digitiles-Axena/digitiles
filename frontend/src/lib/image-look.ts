/**
 * Browser side of search by image: turns the customer's photo, product textures and drawn swatches into looks
 * (domain/image-match.ts). Everything runs on the device; the customer's photo is never uploaded.
 */
import type { ProductCard, Swatch } from '@/contracts';
import { paintIllustration } from '@/components/visualizer/engine/illustration';
import { describePixels, swatchFromWords, type Look, type LookCandidate } from '@/domain/image-match';

/** Looks are measured on this many pixels a side. */
export const LOOK_SIZE = 128;

type Canvas = HTMLCanvasElement | OffscreenCanvas;
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function canvas(w: number, h: number): Canvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
const ctx2d = (c: Canvas) => c.getContext('2d', { willReadFrequently: true }) as Ctx | null;

/** A square of a picture, in the picture's own pixels. */
export interface Frame {
  x: number;
  y: number;
  size: number;
}

function lookOfSource(src: CanvasImageSource, frame: Frame): Look | null {
  const c = canvas(LOOK_SIZE, LOOK_SIZE);
  const g = ctx2d(c);
  if (!g) return null;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, frame.x, frame.y, frame.size, frame.size, 0, 0, LOOK_SIZE, LOOK_SIZE);
  return describePixels(g.getImageData(0, 0, LOOK_SIZE, LOOK_SIZE).data, LOOK_SIZE, LOOK_SIZE);
}

/** Decodes the customer's photo (EXIF orientation applied, as the browser shows it). */
export const decodePhoto = (file: Blob) => createImageBitmap(file, { imageOrientation: 'from-image' });

/** The look of a square of the customer's photo. */
export const lookOfPhoto = (bitmap: ImageBitmap, frame: Frame) => lookOfSource(bitmap, frame);

/** The middle square of a picture: product textures are whole tile faces, sometimes with a bevelled edge. */
const middleSquare = (w: number, h: number, share = 0.8): Frame => {
  const size = Math.min(w, h) * share;
  return { x: (w - size) / 2, y: (h - size) / 2, size };
};

/* ---------- Drawn swatches ---------- */

const drawn = new Map<string, Look | null>();

/**
 * The look of a swatch, drawn the way the visualizer draws illustrated faces. Drawn at 256 px and measured at 128,
 * the scale the thresholds in domain/image-match.ts were set for.
 */
export function lookOfSwatch(swatch: Swatch, seed: string): Look | null {
  const key = `${seed}|${swatch.base}|${swatch.accent}|${swatch.pattern}`;
  if (drawn.has(key)) return drawn.get(key)!;
  const side = 256;
  const c = canvas(side, side);
  const g = ctx2d(c);
  let look: Look | null = null;
  if (g) {
    paintIllustration(g, swatch, seed, side, side);
    look = lookOfSource(c, { x: 0, y: 0, size: side });
  }
  drawn.set(key, look);
  return look;
}

/* ---------- Product textures (fetched, measured once per visit) ---------- */

// In memory only: the browser's HTTP cache already keeps the images, and measuring one takes a few milliseconds.
const textureLooks = new Map<string, Look>();
const readCache = () => textureLooks;
const remember = (url: string, look: Look) => textureLooks.set(url, look);

/** The look of a product texture face. Null when it cannot be read. */
export async function lookOfTexture(url: string, signal?: AbortSignal): Promise<Look | null> {
  const hit = readCache().get(url);
  if (hit) return hit;
  try {
    // fetch (not <img>) so mock-mode files go through the mock API, and the bitmap is never "tainted".
    const res = await fetch(url, { mode: 'cors', credentials: 'omit', signal });
    if (!res.ok) return null;
    const bitmap = await createImageBitmap(await res.blob());
    try {
      const look = lookOfSource(bitmap, middleSquare(bitmap.width, bitmap.height));
      if (look) remember(url, look);
      return look;
    } finally {
      bitmap.close();
    }
  } catch {
    return null;
  }
}

/* ---------- Candidates ---------- */

/**
 * The quick look of a product, without downloading anything: its own swatch where the swatch is real (mock data),
 * otherwise a drawing made from its colour and pattern words. Null when neither is known.
 */
export function quickLook(card: ProductCard): LookCandidate<ProductCard> | null {
  if (card.look?.swatchIsReal) {
    const look = lookOfSwatch(card.swatch, card.id);
    return look ? { item: card, look, source: 'drawing' } : null;
  }
  const swatch = swatchFromWords(card.look?.colour ?? null, card.look?.pattern ?? null);
  const look = swatch ? lookOfSwatch(swatch, card.id) : null;
  return look ? { item: card, look, source: 'description' } : null;
}

/**
 * Quick looks for many products, a few at a time so the page stays responsive (about 7 ms a product on a desktop,
 * several times that on a phone). Products that cannot be compared are counted in `skipped`.
 */
export async function quickLooks(
  cards: ProductCard[],
  onProgress?: (done: number) => void,
  signal?: AbortSignal,
): Promise<{ candidates: LookCandidate<ProductCard>[]; skipped: number }> {
  const candidates: LookCandidate<ProductCard>[] = [];
  let skipped = 0;
  for (let i = 0; i < cards.length; i++) {
    if (signal?.aborted) break;
    if (i > 0 && i % 8 === 0) {
      onProgress?.(i);
      await new Promise((r) => setTimeout(r, 0));
    }
    const c = quickLook(cards[i]!);
    if (c) candidates.push(c);
    else skipped++;
  }
  onProgress?.(cards.length);
  return { candidates, skipped };
}

/**
 * Replaces quick looks with texture looks for products that have an approved texture, at most `limit` of them
 * (the ones that ranked best on their quick look come first), four downloads at a time.
 */
export async function withTextures(
  ranked: ProductCard[],
  limit: number,
  signal?: AbortSignal,
): Promise<Map<string, Look>> {
  const queue = ranked.filter((c) => c.visualizer?.faces[0]).slice(0, limit);
  const out = new Map<string, Look>();
  const worker = async () => {
    for (let c = queue.shift(); c; c = queue.shift()) {
      if (signal?.aborted) return;
      const look = await lookOfTexture(c.visualizer!.faces[0]!.url, signal);
      if (look) out.set(c.id, look);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return out;
}
