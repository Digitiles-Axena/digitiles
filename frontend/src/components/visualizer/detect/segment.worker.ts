/// <reference lib="webworker" />
/**
 * Surface detection in a Web Worker: SAM 2.1 tiny or SlimSAM (both Apache-2.0) through transformers.js on
 * WebAssembly. The photo never
 * leaves the device; only the model files are downloaded (once, then cached by the browser).
 *
 * Messages in:  load → embed (one photo) → segment (prompt sets, any number of times).
 *               load → restore (a photo embedded earlier, possibly by another worker) → segment.
 * Messages out: progress, ready, embedded (with the photo's embedding), masks, error.
 *
 * Reading a photo needs a lot of memory at its peak (about 1.2 GB with SAM 2.1 tiny), which WebAssembly never gives
 * back, so the page
 * keeps the (small) embedding and ends the worker after detection; taps later run in a fresh worker that only
 * decodes.
 */
import { AutoModel, AutoProcessor, RawImage, Tensor, env } from '@huggingface/transformers';
import { stabilityScore, type PromptPoint } from '@/domain/masks';

/** A photo's embedding and the sizes needed to scale masks back to it (about 17 MB for SAM 2.1 tiny, 8 MB for SlimSAM). */
export interface EmbeddingState {
  id: string;
  tensors: Record<string, { type: string; data: Float32Array; dims: number[] }>;
  originalSizes: number[][];
  reshapedSizes: number[][];
}

export type WorkerIn =
  | { type: 'load'; model: string; revision: string; modelHost?: string; wasmBase?: string }
  | { type: 'embed'; id: string; width: number; height: number; rgba: Uint8ClampedArray }
  | { type: 'restore'; state: EmbeddingState }
  | { type: 'segment'; req: number; id: string; sets: PromptPoint[][] };

export interface WorkerCandidate {
  width: number;
  height: number;
  data: Uint8Array;
  score: number;
  stability: number;
}

export type WorkerOut =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'ready' }
  | { type: 'embedded'; id: string; ms: number; state: EmbeddingState }
  | { type: 'masks'; req: number; sets: WorkerCandidate[][] }
  | { type: 'error'; req?: number; stage: 'load' | 'embed' | 'restore' | 'segment'; message: string };

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const post = (m: WorkerOut, transfer: Transferable[] = []) => ctx.postMessage(m, transfer);

/** The parts of SamModel used here (its declared type is the generic PreTrainedModel). */
type Model = {
  get_image_embeddings(inputs: unknown): Promise<Record<string, unknown>>;
  (inputs: Record<string, unknown>): Promise<unknown>;
};
type Processor = Awaited<ReturnType<typeof AutoProcessor.from_pretrained>>;
let model: Model | null = null;
let processor: Processor | null = null;
let current: { id: string; inputs: Record<string, unknown>; embeddings: Record<string, unknown> } | null =
  null;

const sizes = (v: unknown): number[][] => (v as number[][]).map((r) => r.map(Number));

async function load(m: Extract<WorkerIn, { type: 'load' }>) {
  env.allowLocalModels = false;
  if (m.modelHost) env.remoteHost = m.modelHost;
  const onnx = env.backends.onnx as {
    wasm?: { wasmPaths?: unknown; numThreads?: number };
    versions?: { web?: string };
  };
  if (onnx.wasm) {
    // The plain WebAssembly build (about 14 MB, 3–4 MB compressed); the default one also carries WebGPU support.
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
  const [sam, proc] = await Promise.all([
    // AutoModel: SAM (SlimSAM) and SAM 2 checkpoints both work.
    AutoModel.from_pretrained(m.model, {
      revision: m.revision,
      dtype: 'q8',
      device: 'wasm',
      // Without the arena, memory stays near the real peak instead of growing in doubling steps (3.6 GB measured).
      session_options: { enableCpuMemArena: false },
      progress_callback,
    }),
    AutoProcessor.from_pretrained(m.model, { revision: m.revision }),
  ]);
  model = sam as unknown as Model;
  processor = proc;
  post({ type: 'ready' });
}

async function embed(m: Extract<WorkerIn, { type: 'embed' }>) {
  if (!model || !processor) throw new Error('not loaded');
  const t = performance.now();
  const image = new RawImage(m.rgba, m.width, m.height, 4).rgb();
  const inputs = (await processor(image)) as Record<string, unknown>;
  const embeddings = await model.get_image_embeddings(inputs);
  current = { id: m.id, inputs, embeddings };
  const tensors: EmbeddingState['tensors'] = {};
  const transfer: Transferable[] = [];
  for (const [name, v] of Object.entries(embeddings)) {
    const tensor = v as Tensor;
    const data = (tensor.data as Float32Array).slice();
    tensors[name] = { type: tensor.type, data, dims: [...tensor.dims] };
    transfer.push(data.buffer);
  }
  const state: EmbeddingState = {
    id: m.id,
    tensors,
    originalSizes: sizes(inputs.original_sizes),
    reshapedSizes: sizes(inputs.reshaped_input_sizes),
  };
  post({ type: 'embedded', id: m.id, ms: Math.round(performance.now() - t), state }, transfer);
}

function restore(m: Extract<WorkerIn, { type: 'restore' }>) {
  const embeddings: Record<string, unknown> = {};
  for (const [name, t] of Object.entries(m.state.tensors)) {
    embeddings[name] = new Tensor(t.type as 'float32', t.data, t.dims);
  }
  current = {
    id: m.state.id,
    inputs: { original_sizes: m.state.originalSizes, reshaped_input_sizes: m.state.reshapedSizes },
    embeddings,
  };
}

async function segment(m: Extract<WorkerIn, { type: 'segment' }>) {
  if (!model || !processor || !current || current.id !== m.id) throw new Error('not embedded');
  const { inputs, embeddings } = current;
  const reshaped = (inputs.reshaped_input_sizes as number[][])[0]!;
  const [rh, rw] = reshaped as [number, number];
  const out: WorkerCandidate[][] = [];
  const transfer: Transferable[] = [];
  for (const points of m.sets) {
    const input_points = new Tensor(
      'float32',
      points.flatMap(([x, y]) => [x * rw, y * rh]),
      [1, 1, points.length, 2],
    );
    const input_labels = new Tensor('int64', new BigInt64Array(points.map((p) => BigInt(p[2]))), [
      1,
      1,
      points.length,
    ]);
    const result = (await model({ ...embeddings, input_points, input_labels })) as {
      pred_masks: Tensor;
      iou_scores: Tensor;
    };
    const masks = (
      await (
        processor as unknown as {
          post_process_masks: (...a: unknown[]) => Promise<Tensor[]>;
        }
      ).post_process_masks(result.pred_masks, inputs.original_sizes, inputs.reshaped_input_sizes)
    )[0]!;
    const [, k, h, w] = masks.dims as [number, number, number, number];
    const logits = result.pred_masks.data as Float32Array;
    const [, , , lh, lw] = result.pred_masks.dims as number[];
    const scores = result.iou_scores.data as Float32Array;
    const bools = masks.data as unknown as ArrayLike<number | boolean>;
    const cands: WorkerCandidate[] = [];
    for (let c = 0; c < k; c++) {
      const data = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) data[i] = bools[c * w * h + i] ? 1 : 0;
      cands.push({
        width: w,
        height: h,
        data,
        score: scores[c]!,
        stability: stabilityScore(logits, c * lh! * lw!, lh! * lw!),
      });
      transfer.push(data.buffer);
    }
    out.push(cands);
  }
  post({ type: 'masks', req: m.req, sets: out }, transfer);
}

ctx.onmessage = (e: MessageEvent<WorkerIn>) => {
  const m = e.data;
  const run =
    m.type === 'load'
      ? load(m)
      : m.type === 'embed'
        ? embed(m)
        : m.type === 'restore'
          ? Promise.resolve(restore(m))
          : segment(m);
  run.catch((err: unknown) =>
    post({
      type: 'error',
      req: m.type === 'segment' ? m.req : undefined,
      stage: m.type,
      message: err instanceof Error ? err.message : String(err),
    }),
  );
};
