// Server fallback for visualizer surface detection: the same model the browser runs (SAM 2.1 tiny, Apache-2.0),
// on the CPU. Also room depth for the wall layout (Depth Anything V2 Small, Apache-2.0), in the same queue.
// Off unless SEGMENT_FALLBACK=on. The model loads on first use (downloaded once into SEGMENT_CACHE_DIR).
// Photos are decoded in memory and dropped after the answer; nothing is written to disk or storage.
// One photo is processed at a time (about 0.8 GB of memory at its peak with SAM 2.1 tiny; 1.8 GB with SlimSAM); a
// short queue absorbs bursts and anything beyond it is turned away.

const path = require('path');

const MODEL = process.env.SEGMENT_MODEL || 'onnx-community/sam2.1-hiera-tiny-ONNX';
const REVISION = process.env.SEGMENT_MODEL_REVISION || 'b9034919d2d898944252ac8984061e0efa48ed21';
const DEPTH_MODEL = process.env.DEPTH_MODEL || 'onnx-community/depth-anything-v2-small';
const DEPTH_REVISION = process.env.DEPTH_MODEL_REVISION || '4472b7362082ad9968fee890ca0f1e5aca36b93d';
const MAX_QUEUE = 3;
const MAX_SIDE = 2048;
/** Long side of the depth map sent back (the browser's room layout uses about 100 cells across). */
const DEPTH_SIZE = 192;

class SegmentError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code; // 'busy' | 'bad-image'
  }
}

let engine = null; // Promise<{ T, model, processor }>
let depthEngine = null; // Promise<{ T, estimate }>
let pending = 0;
let tail = Promise.resolve();
let override = null;
let depthOverride = null;

const isEnabled = () => override !== null || depthOverride !== null || process.env.SEGMENT_FALLBACK === 'on';

function transformers() {
  const T = require('@huggingface/transformers');
  T.env.allowLocalModels = false;
  T.env.cacheDir = path.resolve(process.env.SEGMENT_CACHE_DIR || '.cache/models');
  return T;
}

function loadDepth() {
  if (!depthEngine) {
    depthEngine = (async () => {
      const T = transformers();
      const estimate = await T.pipeline('depth-estimation', DEPTH_MODEL, {
        revision: DEPTH_REVISION,
        dtype: 'q8',
        session_options: { enableCpuMemArena: false },
      });
      return { T, estimate };
    })();
    depthEngine.catch(() => {
      depthEngine = null;
    });
  }
  return depthEngine;
}

function load() {
  if (!engine) {
    engine = (async () => {
      const T = transformers();
      const [model, processor] = await Promise.all([
        // Without the CPU arena, memory goes back to ~250 MB after each photo (with it, SlimSAM kept growing: 3.6 GB
        // after two photos).
        T.AutoModel.from_pretrained(MODEL, { revision: REVISION, dtype: 'q8', session_options: { enableCpuMemArena: false } }),
        T.AutoProcessor.from_pretrained(MODEL, { revision: REVISION }),
      ]);
      return { T, model, processor };
    })();
    engine.catch(() => {
      engine = null;
    });
  }
  return engine;
}

/** Share of confident pixels among likely ones in a candidate's logits: high for clean, stable masks. */
function stabilityScore(logits, offset, length) {
  let hi = 0;
  let lo = 0;
  for (let i = offset; i < offset + length; i++) {
    const v = logits[i];
    if (v > 1) hi++;
    if (v > -1) lo++;
  }
  return lo > 0 ? hi / lo : 0;
}

/** Run lengths of a 0/1 mask, starting with a (possibly empty) run of 0s. */
function encodeRle(bits, offset, length) {
  const runs = [];
  let cur = 0;
  let n = 0;
  for (let i = offset; i < offset + length; i++) {
    const v = bits[i] ? 1 : 0;
    if (v === cur) n++;
    else {
      runs.push(n);
      cur = v;
      n = 1;
    }
  }
  runs.push(n);
  return runs;
}

async function readPhoto(T, image) {
  let raw;
  try {
    raw = await T.RawImage.fromBlob(new Blob([image.buffer], { type: image.contentType }));
  } catch {
    throw new SegmentError('bad-image', 'The photo could not be read');
  }
  if (raw.width > MAX_SIDE || raw.height > MAX_SIDE) {
    throw new SegmentError('bad-image', `The photo must be at most ${MAX_SIDE} pixels on each side`);
  }
  return raw;
}

async function run(image, sets) {
  const { T, model, processor } = await load();
  const raw = await readPhoto(T, image);
  const inputs = await processor(raw.rgb());
  const embeddings = await model.get_image_embeddings(inputs);
  const [rh, rw] = inputs.reshaped_input_sizes[0];
  const out = [];
  for (const points of sets) {
    const input_points = new T.Tensor('float32', points.flatMap(([x, y]) => [x * rw, y * rh]), [1, 1, points.length, 2]);
    const input_labels = new T.Tensor('int64', new BigInt64Array(points.map((p) => BigInt(p[2]))), [1, 1, points.length]);
    const result = await model({ ...embeddings, input_points, input_labels });
    const masks = (await processor.post_process_masks(result.pred_masks, inputs.original_sizes, inputs.reshaped_input_sizes))[0];
    const [, k, h, w] = masks.dims;
    const [, , , lh, lw] = result.pred_masks.dims;
    const candidates = [];
    for (let c = 0; c < k; c++) {
      candidates.push({
        rle: encodeRle(masks.data, c * w * h, w * h),
        score: result.iou_scores.data[c],
        stability: stabilityScore(result.pred_masks.data, c * lh * lw, lh * lw),
      });
    }
    out.push({ candidates, width: w, height: h });
  }
  const width = out[0]?.width ?? raw.width;
  const height = out[0]?.height ?? raw.height;
  return { width, height, sets: out.map((s) => ({ candidates: s.candidates })) };
}

/**
 * A depth map averaged down to at most `max` on the long side, as 16-bit values from its lowest (0) to its highest
 * (65535): { width, height, data } with data as base64 of little-endian values, row-major from the top-left.
 */
function packDepth(width, height, values, max = DEPTH_SIZE) {
  const k = Math.min(1, max / Math.max(width, height));
  const w = Math.max(1, Math.round(width * k));
  const h = Math.max(1, Math.round(height * k));
  const sum = new Float64Array(w * h);
  const n = new Float64Array(w * h);
  for (let y = 0; y < height; y++) {
    const row = Math.min(h - 1, Math.floor((y / height) * h)) * w;
    for (let x = 0; x < width; x++) {
      const i = row + Math.min(w - 1, Math.floor((x / width) * w));
      sum[i] += values[y * width + x];
      n[i]++;
    }
  }
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < sum.length; i++) {
    sum[i] = n[i] > 0 ? sum[i] / n[i] : 0;
    if (sum[i] < lo) lo = sum[i];
    if (sum[i] > hi) hi = sum[i];
  }
  const scale = hi > lo ? 65535 / (hi - lo) : 0;
  const buf = Buffer.alloc(w * h * 2);
  for (let i = 0; i < sum.length; i++) buf.writeUInt16LE(Math.round((sum[i] - lo) * scale), i * 2);
  return { width: w, height: h, data: buf.toString('base64') };
}

async function runDepth(image) {
  const { T, estimate } = await loadDepth();
  const raw = await readPhoto(T, image);
  const out = await estimate(raw.rgb());
  const [h, w] = out.predicted_depth.dims.slice(-2);
  return packDepth(w, h, out.predicted_depth.data);
}

/** Runs a job in the shared queue (one photo at a time), or turns it away when the queue is full. */
function enqueue(fn) {
  if (pending >= MAX_QUEUE) return Promise.reject(new SegmentError('busy', 'Server detection is busy'));
  pending++;
  const job = tail.then(fn);
  tail = job.catch(() => undefined);
  return job.finally(() => {
    pending--;
  });
}

/**
 * Masks for each prompt set on one photo: { width, height, sets: [{ candidates: [{ rle, score, stability }] }] }.
 * `image` is { buffer, contentType }; points are [x, y, label] with x and y as fractions of the photo.
 */
function segment(image, sets) {
  return enqueue(() => (override ? override(image, sets) : run(image, sets)));
}

/** Relative depth of one photo (larger = nearer), packed small: see packDepth. `image` is { buffer, contentType }. */
function depth(image) {
  return enqueue(() => (depthOverride ? depthOverride(image) : runDepth(image)));
}

/** Tests: replace the model with a function (or null to restore it). */
function setForTests(fn) {
  override = fn;
}

/** Tests: replace the depth model with a function (or null to restore it). */
function setDepthForTests(fn) {
  depthOverride = fn;
}

module.exports = {
  isEnabled,
  segment,
  depth,
  setForTests,
  setDepthForTests,
  SegmentError,
  encodeRle,
  stabilityScore,
  packDepth,
};
