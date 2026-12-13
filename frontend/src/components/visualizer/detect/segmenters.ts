/**
 * The two ways to run surface detection: in the browser (a Web Worker with the model; the photo stays on the
 * device) or on the DigiTiles server (the fallback for phones that cannot run the model; the photo is sent, used
 * and not stored).
 */
import type { Segmenter } from '@/domain/detect';
import { decodeRle, type MaskCandidate, type PromptPoint } from '@/domain/masks';
import { visualizerService } from '@/services/visualizer';
import type { EmbeddingState, WorkerIn, WorkerOut } from './segment.worker';

/**
 * Model and pinned revision (both Apache-2.0). SAM 2.1 tiny is the default: its peak memory while reading a photo
 * is about 1.2 GB in Chrome, against 3.6 GB for SlimSAM, which phones cannot spare. SlimSAM downloads less (about
 * 17 MB against 64 MB): `Xenova/slimsam-77-uniform` at revision `5850ab45f587c112167512ffef949107115e26a0`.
 * Override to self-host the files (same path layout as Hugging Face).
 */
export const SEG_MODEL = process.env.NEXT_PUBLIC_SEG_MODEL || 'onnx-community/sam2.1-hiera-tiny-ONNX';
export const SEG_REVISION =
  process.env.NEXT_PUBLIC_SEG_MODEL_REVISION || 'b9034919d2d898944252ac8984061e0efa48ed21';
const MODEL_HOST = process.env.NEXT_PUBLIC_SEG_MODEL_HOST || undefined;
const WASM_BASE = process.env.NEXT_PUBLIC_SEG_WASM_BASE || undefined;
/** Rough download size for the first use (8-bit model files plus the compressed WebAssembly runtime). */
const DOWNLOAD_MB: Record<string, number> = {
  'onnx-community/sam2.1-hiera-tiny-ONNX': 64,
  'Xenova/slimsam-77-uniform': 17,
};
export const FIRST_DOWNLOAD_MB = DOWNLOAD_MB[SEG_MODEL] ?? 64;

/** The photo as the model sees it: at most 1024 px on the long side. */
export interface DetectImage {
  id: string;
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  jpeg: Blob;
}

export type SegFailure = 'unsupported' | 'memory' | 'download' | 'slow' | 'failed';
export class SegError extends Error {
  constructor(public reason: SegFailure) {
    super(reason);
  }
}

/** Without progress for this long while loading, or this long for one photo, the browser path gives up. */
const STALL_MS = 45_000;
const EMBED_MS = 60_000;
const SEGMENT_MS = 30_000;

export class BrowserSegmenter implements Segmenter {
  private worker: Worker | null = null;
  private ready: Promise<void> | null = null;
  private embedded: string | null = null;
  private image: DetectImage | null = null;
  /** The photo's embedding, kept here so the worker can be ended after detection and restored for taps. */
  private state: EmbeddingState | null = null;
  private req = 0;
  private waiters = new Map<
    number,
    { resolve: (c: MaskCandidate[][]) => void; reject: (e: Error) => void }
  >();
  private listeners = new Set<(m: WorkerOut) => void>();

  static supported() {
    return typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined';
  }

  /**
   * Reading a photo needs about 1.2 GB of memory at its peak (SAM 2.1 tiny); phones that report less than 4 GB of
   * RAM go to the server or manual corners instead. (Browsers that don't report memory are tried.)
   */
  static enoughMemory() {
    const gb = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    return gb === undefined || gb >= 4;
  }

  private start() {
    if (this.worker) return this.worker;
    const w = new Worker(new URL('./segment.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<WorkerOut>) => {
      const m = e.data;
      if (m.type === 'masks') {
        const p = this.waiters.get(m.req);
        this.waiters.delete(m.req);
        p?.resolve(
          m.sets.map((cands) =>
            cands.map((c) => ({
              mask: { width: c.width, height: c.height, data: c.data },
              score: c.score,
              stability: c.stability,
            })),
          ),
        );
      } else if (m.type === 'error' && m.req !== undefined) {
        const p = this.waiters.get(m.req);
        this.waiters.delete(m.req);
        p?.reject(new SegError('failed'));
      }
      this.listeners.forEach((l) => l(m));
    };
    w.onerror = () =>
      this.listeners.forEach((l) => l({ type: 'error', stage: 'load', message: 'worker error' }));
    this.worker = w;
    return w;
  }

  private send(m: WorkerIn) {
    this.start().postMessage(m);
  }

  /** Waits for a worker message, failing after `ms` without progress. */
  private waitFor(
    match: (m: WorkerOut) => boolean,
    ms: number,
    fail: SegFailure,
    onProgress?: (m: WorkerOut) => void,
  ) {
    return new Promise<WorkerOut>((resolve, reject) => {
      let timer = setTimeout(() => done(new SegError(fail)), ms);
      const listener = (m: WorkerOut) => {
        if (m.type === 'progress') {
          clearTimeout(timer);
          timer = setTimeout(() => done(new SegError(fail)), ms);
          onProgress?.(m);
          return;
        }
        if (m.type === 'error') return done(new SegError(m.stage === 'load' ? 'download' : 'failed'));
        if (match(m)) done(null, m);
      };
      const done = (err: Error | null, m?: WorkerOut) => {
        clearTimeout(timer);
        this.listeners.delete(listener);
        if (err) reject(err);
        else resolve(m!);
      };
      this.listeners.add(listener);
    });
  }

  /** Loads the model (downloading it the first time) and reads the photo. */
  async prepare(image: DetectImage, onProgress: (loaded: number, total: number) => void) {
    if (!BrowserSegmenter.supported()) throw new SegError('unsupported');
    if (!BrowserSegmenter.enoughMemory()) throw new SegError('memory');
    if (this.state?.id !== image.id) {
      await this.load(onProgress);
      const done = this.waitFor((m) => m.type === 'embedded' && m.id === image.id, EMBED_MS, 'slow');
      // A copy: the caller keeps its pixels.
      this.send({
        type: 'embed',
        id: image.id,
        width: image.width,
        height: image.height,
        rgba: image.rgba.slice(),
      });
      const m = await done;
      if (m.type === 'embedded') this.state = m.state;
      this.embedded = image.id;
    }
    this.image = image;
  }

  /** Starts the worker and loads the model (from the browser cache after the first time). */
  private async load(onProgress?: (loaded: number, total: number) => void) {
    if (!this.ready) {
      this.ready = this.waitFor(
        (m) => m.type === 'ready',
        STALL_MS,
        'download',
        (m) => {
          if (m.type === 'progress') onProgress?.(m.loaded, m.total);
        },
      ).then(() => undefined);
      this.send({
        type: 'load',
        model: SEG_MODEL,
        revision: SEG_REVISION,
        modelHost: MODEL_HOST,
        wasmBase: WASM_BASE,
      });
      this.ready.catch(() => {
        this.ready = null;
      });
    }
    await this.ready;
  }

  /** Ends the worker to give its memory back; the embedding is kept, so taps still work (in a fresh worker). */
  release() {
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
    this.embedded = null;
    this.waiters.forEach((w) => w.reject(new SegError('failed')));
    this.waiters.clear();
  }

  async segment(sets: PromptPoint[][]): Promise<MaskCandidate[][]> {
    const image = this.image;
    const state = this.state;
    if (!image || state?.id !== image.id) throw new SegError('failed');
    if (this.embedded !== image.id) {
      // The worker was ended after detection: a fresh one only decodes, from the kept embedding.
      await this.load();
      this.send({ type: 'restore', state });
      this.embedded = image.id;
    }
    const req = ++this.req;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiters.delete(req);
        reject(new SegError('slow'));
      }, SEGMENT_MS);
      this.waiters.set(req, {
        resolve: (c) => {
          clearTimeout(timer);
          resolve(c);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      this.send({ type: 'segment', req, id: image.id, sets });
    });
  }

  dispose() {
    this.release();
    this.state = null;
    this.image = null;
  }
}

/** Server fallback: each call sends the (small) photo; the server keeps nothing. */
export class ServerSegmenter implements Segmenter {
  constructor(private image: DetectImage) {}

  async segment(sets: PromptPoint[][]): Promise<MaskCandidate[][]> {
    const r = await visualizerService.segment(this.image.jpeg, sets);
    return r.sets.map((s) =>
      s.candidates.flatMap((c) => {
        const mask = decodeRle(c.rle, r.width, r.height);
        return mask ? [{ mask, score: c.score, stability: c.stability }] : [];
      }),
    );
  }
}

/** The photo at detection size, as pixels and as a JPEG (for the server fallback). */
export async function detectionImage(url: string, max = 1024): Promise<DetectImage> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const width = Math.max(1, Math.round(img.naturalWidth * k));
  const height = Math.max(1, Math.round(img.naturalHeight * k));
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, width, height);
  const rgba = ctx.getImageData(0, 0, width, height).data;
  const jpeg = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.85));
  if (!jpeg) throw new SegError('failed');
  return { id: url, width, height, rgba, jpeg };
}
