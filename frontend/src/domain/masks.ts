/**
 * Binary masks from surface detection (one byte per pixel, 1 = surface), and the helpers photo mode needs:
 * choosing among the model's candidate masks, cleaning specks, run-length transport and the floor's top edge.
 */

export interface BinaryMask {
  width: number;
  height: number;
  /** Row-major from the top-left, 0 or 1. */
  data: Uint8Array;
}

/** A prompt point in photo fractions (0..1) with label 1 = "this is the surface", 0 = "this is not". */
export type PromptPoint = [x: number, y: number, label: 0 | 1];

/** One candidate mask from the segmentation model. */
export interface MaskCandidate {
  mask: BinaryMask;
  /** The model's own predicted IoU. */
  score: number;
  /** Share of the mask that survives moving the logit threshold from −1 to +1 (SAM's stability score). */
  stability: number;
}

export type SurfaceKind = 'floor' | 'walls';

export const maskArea = (m: BinaryMask) => {
  let n = 0;
  for (let i = 0; i < m.data.length; i++) n += m.data[i]!;
  return n;
};

const at = (m: BinaryMask, [x, y]: readonly [number, number]) =>
  m.data[
    Math.min(m.height - 1, Math.max(0, Math.floor(y * m.height))) * m.width +
      Math.min(m.width - 1, Math.max(0, Math.floor(x * m.width)))
  ]!;

/** Stability score from low-resolution logits (SAM): |logit > 1| / |logit > −1|. */
export function stabilityScore(
  logits: ArrayLike<number>,
  offset = 0,
  length = logits.length - offset,
): number {
  let hi = 0;
  let lo = 0;
  for (let i = offset; i < offset + length; i++) {
    const v = logits[i]!;
    if (v > 1) hi++;
    if (v > -1) lo++;
  }
  return lo > 0 ? hi / lo : 0;
}

/**
 * Picks the best candidate for a surface: it must cover most positive points and avoid the negative ones, and have
 * a sensible size (and for the floor, sit low in the photo). Among those, the steadiest mask with a good model
 * score wins; the model's scores alone are often all close to 1.
 */
export function pickMask(
  cands: MaskCandidate[],
  points: PromptPoint[],
  kind: SurfaceKind,
): MaskCandidate | null {
  let best: MaskCandidate | null = null;
  let bestScore = -Infinity;
  for (const c of cands) {
    const share = maskArea(c.mask) / (c.mask.width * c.mask.height);
    if (share < 0.02 || share > 0.9) continue;
    const pos = points.filter((p) => p[2] === 1);
    const neg = points.filter((p) => p[2] === 0);
    const hits = pos.filter((p) => at(c.mask, [p[0], p[1]]) === 1).length;
    if (pos.length > 0 && hits < Math.ceil(pos.length * 0.6)) continue;
    if (neg.some((p) => at(c.mask, [p[0], p[1]]) === 1)) continue;
    if (kind === 'floor' && centroidY(c.mask) < 0.45) continue;
    const s = c.stability * Math.min(1, c.score);
    if (s > bestScore) {
      bestScore = s;
      best = c;
    }
  }
  return best;
}

function centroidY(m: BinaryMask) {
  let sy = 0;
  let n = 0;
  for (let y = 0; y < m.height; y++) {
    for (let x = 0; x < m.width; x++) {
      if (m.data[y * m.width + x]) {
        sy += y;
        n++;
      }
    }
  }
  return n ? sy / n / m.height : 0;
}

/** Connected regions (4-neighbour) of pixels equal to `value`; returns labels (0 = other value) and region sizes. */
function regions(
  m: BinaryMask,
  value: 0 | 1,
): { labels: Int32Array; sizes: number[]; touchesEdge: boolean[] } {
  const { width: w, height: h, data } = m;
  const labels = new Int32Array(w * h);
  const sizes = [0];
  const touchesEdge = [false];
  const stack: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (data[i] !== value || labels[i]) continue;
    const id = sizes.length;
    let size = 0;
    let edge = false;
    labels[i] = id;
    stack.push(i);
    while (stack.length) {
      const j = stack.pop()!;
      size++;
      const x = j % w;
      const y = (j - x) / w;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true;
      const nb = [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, y > 0 ? j - w : -1, y < h - 1 ? j + w : -1];
      for (const k of nb) {
        if (k >= 0 && data[k] === value && !labels[k]) {
          labels[k] = id;
          stack.push(k);
        }
      }
    }
    sizes.push(size);
    touchesEdge.push(edge);
  }
  return { labels, sizes, touchesEdge };
}

/**
 * Removes specks: surface islands smaller than `minShare` of the image, and enclosed holes smaller than that
 * (noise; larger holes are furniture and stay). Returns a new mask.
 */
export function cleanMask(m: BinaryMask, minShare = 0.002): BinaryMask {
  const min = Math.max(1, Math.round(m.width * m.height * minShare));
  const out = new Uint8Array(m.data);
  const on = regions(m, 1);
  for (let i = 0; i < out.length; i++) if (out[i] && on.sizes[on.labels[i]!]! < min) out[i] = 0;
  const cleaned = { ...m, data: out };
  const off = regions(cleaned, 0);
  for (let i = 0; i < out.length; i++) {
    const r = off.labels[i]!;
    if (!out[i] && !off.touchesEdge[r] && off.sizes[r]! < min) out[i] = 1;
  }
  return cleaned;
}

/** Sets (label 1) or clears (label 0) a mask inside another mask, e.g. to apply a tapped "add" or "remove". */
export function combine(base: BinaryMask, part: BinaryMask, label: 0 | 1): BinaryMask {
  const out = new Uint8Array(base.data);
  for (let i = 0; i < out.length; i++) if (part.data[i]) out[i] = label;
  return { ...base, data: out };
}

/** Run-length encoding: alternating run lengths, starting with a run of 0s (possibly empty). */
export function encodeRle(m: BinaryMask): number[] {
  const runs: number[] = [];
  let cur = 0;
  let n = 0;
  for (let i = 0; i < m.data.length; i++) {
    const v = m.data[i] ? 1 : 0;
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

export function decodeRle(runs: readonly number[], width: number, height: number): BinaryMask | null {
  const data = new Uint8Array(width * height);
  let i = 0;
  let v = 0;
  for (const r of runs) {
    if (!Number.isInteger(r) || r < 0 || i + r > data.length) return null;
    if (v) data.fill(1, i, i + r);
    i += r;
    v ^= 1;
  }
  return i === data.length ? { width, height, data } : null;
}

/**
 * The floor's top edge: for each of `columns` evenly spaced columns, the highest floor pixel (as a photo fraction,
 * NaN when the column has no floor). Furniture standing on the floor does not cut the edge; furniture against a
 * wall shows up as outlying columns, which the line fit ignores. Run cleanMask first so stray islands don't count.
 */
export function topProfile(m: BinaryMask, columns = 96): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let c = 0; c < columns; c++) {
    const x = Math.min(m.width - 1, Math.floor(((c + 0.5) / columns) * m.width));
    let y = 0;
    while (y < m.height && !m.data[y * m.width + x]) y++;
    out.push({ x: (x + 0.5) / m.width, y: y < m.height ? y / m.height : NaN });
  }
  return out;
}

/** Nearest-neighbour resize (masks are small enough for this; the renderer smooths the edges). */
export function resizeMask(m: BinaryMask, width: number, height: number): BinaryMask {
  const data = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const sy = Math.min(m.height - 1, Math.floor(((y + 0.5) / height) * m.height));
    for (let x = 0; x < width; x++) {
      const sx = Math.min(m.width - 1, Math.floor(((x + 0.5) / width) * m.width));
      data[y * width + x] = m.data[sy * m.width + sx]!;
    }
  }
  return { width, height, data };
}

/** Default prompts: floor points low in the photo; wall points in the upper side and centre bands. */
export const SEED_POINTS: Record<SurfaceKind, PromptPoint[]> = {
  floor: [
    [0.2, 0.92, 1],
    [0.4, 0.96, 1],
    [0.6, 0.96, 1],
    [0.8, 0.92, 1],
    [0.5, 0.8, 1],
  ],
  walls: [
    [0.12, 0.3, 1],
    [0.5, 0.15, 1],
    [0.88, 0.3, 1],
    [0.5, 0.92, 0],
  ],
};
