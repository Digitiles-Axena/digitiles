/// <reference lib="webworker" />
/**
 * Room depth in a Web Worker: Depth Anything V2 Small (Apache-2.0) through transformers.js on WebAssembly. The photo
 * never leaves the device; only the model files are downloaded (about 27 MB at 8 bits, once, then cached).
 *
 * One message in (`run`: model, photo pixels), then progress messages and one result: relative inverse depth, shrunk
 * to at most DEPTH_SIZE on the long side (the room layout only needs about 100 cells across). The page ends the
 * worker afterwards, which gives its memory back.
 */
import { RawImage, env, pipeline } from '@huggingface/transformers';
import { DEPTH_SIZE, shrinkDepth } from '@/domain/room-layout';

export type DepthIn = {
  type: 'run';
  model: string;
  revision: string;
  modelHost?: string;
  wasmBase?: string;
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
};

export type DepthOut =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'loaded' }
  | { type: 'depth'; width: number; height: number; data: Float32Array; ms: number }
  | { type: 'error'; stage: 'load' | 'run'; message: string };

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const post = (m: DepthOut, transfer: Transferable[] = []) => ctx.postMessage(m, transfer);

type Estimator = (
  image: RawImage,
) => Promise<{ predicted_depth: { dims: number[]; data: ArrayLike<number> } }>;

async function load(m: DepthIn): Promise<Estimator> {
  env.allowLocalModels = false;
  if (m.modelHost) env.remoteHost = m.modelHost;
  const onnx = env.backends.onnx as {
    wasm?: { wasmPaths?: unknown };
    versions?: { web?: string };
  };
  if (onnx.wasm) {
    // The plain WebAssembly build, as for surface detection (the browser has it cached from that step).
    const base = m.wasmBase || `https://cdn.jsdelivr.net/npm/onnxruntime-web@${onnx.versions?.web}/dist/`;
    onnx.wasm.wasmPaths = {
      mjs: `${base}ort-wasm-simd-threaded.mjs`,
      wasm: `${base}ort-wasm-simd-threaded.wasm`,
    };
  }
  const files = new Map<string, { loaded: number; total: number }>();
  const progress_callback = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (p.status !== 'progress' || !p.file) return;
    files.set(p.file, { loaded: p.loaded ?? 0, total: p.total ?? 0 });
    let loaded = 0;
    let total = 0;
    for (const f of files.values()) {
      loaded += f.loaded;
      total += f.total;
    }
    post({ type: 'progress', loaded, total });
  };
  const pipe = await pipeline('depth-estimation', m.model, {
    revision: m.revision,
    dtype: 'q8',
    device: 'wasm',
    session_options: { enableCpuMemArena: false },
    progress_callback,
  });
  return pipe as unknown as Estimator;
}

async function run(m: DepthIn) {
  let estimate: Estimator;
  try {
    estimate = await load(m);
  } catch (e) {
    post({ type: 'error', stage: 'load', message: e instanceof Error ? e.message : String(e) });
    return;
  }
  post({ type: 'loaded' });
  const t = performance.now();
  const out = await estimate(new RawImage(m.rgba, m.width, m.height, 4).rgb());
  const [h, w] = out.predicted_depth.dims.slice(-2) as [number, number];
  const small = shrinkDepth(
    { width: w, height: h, data: Float32Array.from(out.predicted_depth.data) },
    DEPTH_SIZE,
  );
  post({ type: 'depth', ...small, ms: Math.round(performance.now() - t) }, [small.data.buffer]);
}

ctx.onmessage = (e: MessageEvent<DepthIn>) => {
  run(e.data).catch((err: unknown) =>
    post({ type: 'error', stage: 'run', message: err instanceof Error ? err.message : String(err) }),
  );
};
