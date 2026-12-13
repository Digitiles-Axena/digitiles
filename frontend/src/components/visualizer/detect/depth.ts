/**
 * Room depth for the layout step, in the browser (a Web Worker with Depth Anything V2 Small; the photo stays on the
 * device) or on the DigiTiles server (the photo is sent, used and not stored). Either way the result is a small
 * relative depth map for `fitRoomLayout`.
 */
import type { DepthMap } from '@/domain/room-layout';
import { visualizerService } from '@/services/visualizer';
import type { DepthIn, DepthOut } from './depth.worker';
import { BrowserSegmenter, SegError, type DetectImage } from './segmenters';

/**
 * Model and pinned revision (Apache-2.0, as is the upstream `depth-anything/Depth-Anything-V2-Small-hf`). Override
 * to self-host the files (same path layout as Hugging Face); the host and WebAssembly settings are shared with
 * surface detection.
 */
export const DEPTH_MODEL = process.env.NEXT_PUBLIC_DEPTH_MODEL || 'onnx-community/depth-anything-v2-small';
export const DEPTH_REVISION =
  process.env.NEXT_PUBLIC_DEPTH_MODEL_REVISION || '4472b7362082ad9968fee890ca0f1e5aca36b93d';
const MODEL_HOST = process.env.NEXT_PUBLIC_SEG_MODEL_HOST || undefined;
const WASM_BASE = process.env.NEXT_PUBLIC_SEG_WASM_BASE || undefined;
/** Rough download size of the 8-bit model the first time (the WebAssembly runtime is cached from detection). */
export const DEPTH_DOWNLOAD_MB = 27;

/** Without progress for this long while loading, or this long for one photo, the browser path gives up. */
const STALL_MS = 45_000;
const RUN_MS = 60_000;

/** Runs the depth model once in a fresh worker and ends it (its memory is given back). */
export function browserDepth(
  image: DetectImage,
  onProgress: (loaded: number, total: number) => void,
): Promise<DepthMap> {
  if (!BrowserSegmenter.supported()) return Promise.reject(new SegError('unsupported'));
  if (!BrowserSegmenter.enoughMemory()) return Promise.reject(new SegError('memory'));
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./depth.worker.ts', import.meta.url), { type: 'module' });
    let timer: ReturnType<typeof setTimeout>;
    const wait = (ms: number, reason: 'download' | 'slow') => {
      clearTimeout(timer);
      timer = setTimeout(() => done(new SegError(reason)), ms);
    };
    const done = (err: Error | null, depth?: DepthMap) => {
      clearTimeout(timer);
      w.terminate();
      if (err) reject(err);
      else resolve(depth!);
    };
    w.onmessage = (e: MessageEvent<DepthOut>) => {
      const m = e.data;
      if (m.type === 'progress') {
        wait(STALL_MS, 'download');
        onProgress(m.loaded, m.total);
      } else if (m.type === 'loaded') wait(RUN_MS, 'slow');
      else if (m.type === 'depth') done(null, { width: m.width, height: m.height, data: m.data });
      else done(new SegError(m.stage === 'load' ? 'download' : 'failed'));
    };
    w.onerror = () => done(new SegError('failed'));
    wait(STALL_MS, 'download');
    const msg: DepthIn = {
      type: 'run',
      model: DEPTH_MODEL,
      revision: DEPTH_REVISION,
      modelHost: MODEL_HOST,
      wasmBase: WASM_BASE,
      width: image.width,
      height: image.height,
      // A copy: the caller keeps its pixels.
      rgba: image.rgba.slice(),
    };
    w.postMessage(msg);
  });
}

/** Server fallback: sends the (small) photo once; the server keeps nothing. */
export async function serverDepth(image: DetectImage): Promise<DepthMap> {
  const r = await visualizerService.depth(image.jpeg);
  return decodeDepth(r.width, r.height, r.data);
}

/** 16-bit little-endian values in base64 → a depth map; throws when the size does not match. */
export function decodeDepth(width: number, height: number, base64: string): DepthMap {
  const bin = atob(base64);
  if (bin.length !== width * height * 2) throw new SegError('failed');
  const data = new Float32Array(width * height);
  for (let i = 0; i < data.length; i++) data[i] = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8);
  return { width, height, data };
}
