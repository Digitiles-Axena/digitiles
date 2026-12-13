/**
 * Search by image: describes how a tile looks (main colours, detail, lines, grain) and ranks catalogue tiles by how
 * close they look. Pure functions on RGBA pixels; the browser side (decoding, drawing, caching) is in
 * `lib/image-look.ts`.
 *
 * Appearance only: a photo cannot tell the brand, the model or the size, so results are "tiles that look similar",
 * never an identification.
 */
import type { Swatch } from '@/contracts';

export type Lab = readonly [number, number, number];

export interface LookColour {
  lab: Lab;
  /** Mean colour of the cluster, for showing it. */
  hex: string;
  /** Share of the pixels, 0–1. The colours of a look add up to 1. */
  weight: number;
}

export interface Look {
  /** 1–3 main colours, heaviest first. */
  colours: LookColour[];
  /** 0–1: strength of the detail once shading is removed (plain tile ≈ 0, strong veins or speckles higher). */
  contrast: number;
  /** 0–1: how many edges there are (lines, veins, speckles, grout). */
  lines: number;
  /** 0–1: how much the edges run one way (wood grain, linear veins), damped when there are few edges. */
  grain: number;
}

/** Where a candidate's look comes from, shown with each result. */
export type LookSource = 'texture' | 'drawing' | 'description';

/* ---------- Colour ---------- */

const LINEAR = Array.from({ length: 256 }, (_, i) => {
  const v = i / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
});
const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

/** sRGB 0–255 to CIELAB (D65). */
export function rgbToLab(r: number, g: number, b: number): Lab {
  const R = LINEAR[r]!,
    G = LINEAR[g]!,
    B = LINEAR[b]!;
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const fx = f(x),
    fy = f(y),
    fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

const hex2 = (n: number) =>
  Math.round(Math.min(255, Math.max(0, n)))
    .toString(16)
    .padStart(2, '0');
export const rgbHex = (r: number, g: number, b: number) => `#${hex2(r)}${hex2(g)}${hex2(b)}`.toUpperCase();

export function parseHex(hex: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * Colour difference with lightness counted at 60%: the same tile photographed in a darker or brighter room
 * changes mostly in lightness.
 */
export const colourDiff = (p: Lab, q: Lab) => Math.hypot((p[0] - q[0]) * 0.6, p[1] - q[1], p[2] - q[2]);

/* ---------- Describing pixels ---------- */

/** Colours are found on at most this many pixels (a regular sample). */
const SAMPLE_LIMIT = 64 * 64;

/**
 * Describes an RGBA image (any size up to about 128 × 128; larger images are sampled). Transparent pixels are
 * ignored. Returns null when fewer than 64 pixels are usable.
 */
export function describePixels(rgba: Uint8ClampedArray, w: number, h: number): Look | null {
  const n = w * h;
  const L = new Float32Array(n);
  const A = new Float32Array(n);
  const B = new Float32Array(n);
  const R = new Float32Array(n);
  const G = new Float32Array(n);
  const Bl = new Float32Array(n);
  const ok = new Uint8Array(n);
  let count = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (rgba[o + 3]! < 128) continue;
    const lab = rgbToLab(rgba[o]!, rgba[o + 1]!, rgba[o + 2]!);
    L[i] = lab[0];
    A[i] = lab[1];
    B[i] = lab[2];
    R[i] = rgba[o]!;
    G[i] = rgba[o + 1]!;
    Bl[i] = rgba[o + 2]!;
    ok[i] = 1;
    count++;
  }
  if (count < 64) return null;
  const step = Math.max(1, Math.floor(n / SAMPLE_LIMIT));
  return {
    colours: mainColours({ L, A, B, R, G, Bl, ok }, n, step),
    ...texture(L, ok, w, h),
  };
}

type Px = {
  L: Float32Array;
  A: Float32Array;
  B: Float32Array;
  R: Float32Array;
  G: Float32Array;
  Bl: Float32Array;
  ok: Uint8Array;
};

/** k-means (k = 3) in Lab, started at the 15th, 50th and 85th lightness percentiles, so it is deterministic. */
function mainColours(px: Px, n: number, step: number): LookColour[] {
  const idx: number[] = [];
  for (let i = 0; i < n; i += step) if (px.ok[i]) idx.push(i);
  const byL = [...idx].sort((a, b) => px.L[a]! - px.L[b]!);
  const pick = (q: number) => byL[Math.min(byL.length - 1, Math.floor(q * byL.length))]!;
  let centres = [0.15, 0.5, 0.85].map((q) => {
    const i = pick(q);
    return [px.L[i]!, px.A[i]!, px.B[i]!] as [number, number, number];
  });
  const assign = new Uint8Array(idx.length);
  for (let it = 0; it < 10; it++) {
    const sums = centres.map(() => [0, 0, 0, 0]);
    idx.forEach((i, j) => {
      let best = 0,
        bestD = Infinity;
      centres.forEach((c, k) => {
        const d = (px.L[i]! - c[0]) ** 2 + (px.A[i]! - c[1]) ** 2 + (px.B[i]! - c[2]) ** 2;
        if (d < bestD) {
          bestD = d;
          best = k;
        }
      });
      assign[j] = best;
      const s = sums[best]!;
      s[0] += px.L[i]!;
      s[1] += px.A[i]!;
      s[2] += px.B[i]!;
      s[3]! += 1;
    });
    centres = centres.map((c, k) => {
      const s = sums[k]!;
      return s[3]! > 0 ? [s[0]! / s[3]!, s[1]! / s[3]!, s[2]! / s[3]!] : c;
    });
  }
  // Mean RGB per cluster, for display.
  const rgb = centres.map(() => [0, 0, 0, 0]);
  idx.forEach((i, j) => {
    const s = rgb[assign[j]!]!;
    s[0]! += px.R[i]!;
    s[1]! += px.G[i]!;
    s[2]! += px.Bl[i]!;
    s[3]! += 1;
  });
  let clusters = centres
    .map((c, k) => ({ lab: c as Lab, rgb: rgb[k]!, weight: rgb[k]![3]! / idx.length }))
    .filter((c) => c.weight > 0);
  // Merge clusters that look the same, then drop slivers under 5%.
  clusters.sort((a, b) => b.weight - a.weight);
  const merged: typeof clusters = [];
  for (const c of clusters) {
    const same = merged.find((m) => colourDiff(m.lab, c.lab) < 6);
    if (!same) {
      merged.push({ ...c, rgb: [...c.rgb] });
      continue;
    }
    const wsum = same.weight + c.weight;
    same.lab = same.lab.map((v, i) => (v * same.weight + c.lab[i]! * c.weight) / wsum) as unknown as Lab;
    same.rgb = same.rgb.map((v, i) => v + c.rgb[i]!);
    same.weight = wsum;
  }
  clusters = merged.filter((c) => c.weight >= 0.05);
  const total = clusters.reduce((s, c) => s + c.weight, 0);
  return clusters
    .map((c) => ({
      lab: c.lab.map((v) => Math.round(v * 10) / 10) as unknown as Lab,
      hex: rgbHex(c.rgb[0]! / c.rgb[3]!, c.rgb[1]! / c.rgb[3]!, c.rgb[2]! / c.rgb[3]!),
      weight: c.weight / total,
    }))
    .sort((a, b) => b.weight - a.weight);
}

/** Detail, edges and grain from lightness, after removing slow shading (a box blur of 1/8 of the size). */
function texture(L: Float32Array, ok: Uint8Array, w: number, h: number) {
  const r = Math.max(2, Math.round(Math.min(w, h) / 8));
  // Integral images of lightness and of usable pixels.
  const W = w + 1;
  const sum = new Float64Array(W * (h + 1));
  const cnt = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const o = (y + 1) * W + x + 1;
      sum[o] = (ok[i] ? L[i]! : 0) + sum[o - 1]! + sum[o - W]! - sum[o - W - 1]!;
      cnt[o] = ok[i]! + cnt[o - 1]! + cnt[o - W]! - cnt[o - W - 1]!;
    }
  const box = (a: Float64Array, x0: number, y0: number, x1: number, y1: number) =>
    a[y1 * W + x1]! - a[y0 * W + x1]! - a[y1 * W + x0]! + a[y0 * W + x0]!;
  const hp = new Float32Array(w * h);
  const vals = new Float32Array(w * h);
  let nv = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!ok[i]) continue;
      const x0 = Math.max(0, x - r),
        y0 = Math.max(0, y - r),
        x1 = Math.min(w, x + r + 1),
        y1 = Math.min(h, y + r + 1);
      const c = box(cnt, x0, y0, x1, y1);
      const v = L[i]! - (c > 0 ? box(sum, x0, y0, x1, y1) / c : L[i]!);
      hp[i] = v;
      vals[nv++] = v;
    }
  // Robust spread (median absolute deviation): thin grout lines and small glints are a minority of the pixels
  // and barely move it, unlike veins, grain or speckle that cover the face.
  const used = vals.subarray(0, nv);
  const med = percentile(used, 0.5, -100, 100);
  for (let k = 0; k < nv; k++) used[k] = Math.abs(used[k]! - med);
  const spread = 1.4826 * percentile(used, 0.5, 0, 100);

  const gxs = new Float32Array(w * h);
  const gys = new Float32Array(w * h);
  const all = new Float32Array(w * h);
  let ng = 0;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!ok[i] || !ok[i - 1] || !ok[i + 1] || !ok[i - w] || !ok[i + w]) continue;
      const p = (dx: number, dy: number) => hp[i + dy * w + dx]!;
      const gx = p(1, -1) + 2 * p(1, 0) + p(1, 1) - p(-1, -1) - 2 * p(-1, 0) - p(-1, 1);
      const gy = p(-1, 1) + 2 * p(0, 1) + p(1, 1) - p(-1, -1) - 2 * p(0, -1) - p(1, -1);
      gxs[ng] = gx;
      gys[ng] = gy;
      all[ng++] = Math.hypot(gx, gy);
    }
  const mags = all.subarray(0, ng);
  // Grain direction from the middle edges only: the strongest are grout and tile edges, the weakest are noise.
  const lo = Math.max(percentile(mags, 0.5, 0, MAG_MAX), 1),
    hi = percentile(mags, 0.9, 0, MAG_MAX);
  let sxx = 0,
    syy = 0,
    sxy = 0;
  for (let k = 0; k < ng; k++) {
    const m = mags[k]!;
    if (m < lo || m > hi) continue;
    sxx += gxs[k]! ** 2;
    syy += gys[k]! ** 2;
    sxy += gxs[k]! * gys[k]!;
  }
  const coherence = sxx + syy > 1e-6 ? Math.sqrt((sxx - syy) ** 2 + 4 * sxy * sxy) / (sxx + syy) : 0;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const round = (v: number) => Math.round(v * 1000) / 1000;
  return {
    // A photo of a plain tile still has some spread and edges (camera noise, JPEG, glaze): that floor counts as 0.
    contrast: round(clamp((spread - SPREAD_FLOOR) / SPREAD_RANGE)),
    lines: round(clamp((percentile(mags, 0.6, 0, MAG_MAX) - EDGE_FLOOR) / EDGE_RANGE)),
    grain: round(coherence * clamp(percentile(mags, 0.75, 0, MAG_MAX) / 1.5)),
  };
}

/** Lightness spread and edge strength of a photographed plain tile (the floor), and the range above it to 1. */
const SPREAD_FLOOR = 0.9;
const SPREAD_RANGE = 5;
const EDGE_FLOOR = 2.8;
const EDGE_RANGE = 6;

/** Largest Sobel magnitude on lightness (4 × 100 × √2, rounded up). */
const MAG_MAX = 600;
const BINS = 4096;
const hist = new Uint32Array(BINS);

/** Percentile from a histogram (values clamped to [min, max]): linear time, precise to (max − min) / 4096. */
function percentile(values: Float32Array, q: number, min: number, max: number) {
  if (values.length === 0) return 0;
  hist.fill(0);
  const scale = (BINS - 1) / (max - min);
  for (let i = 0; i < values.length; i++) {
    const b = Math.round((Math.min(max, Math.max(min, values[i]!)) - min) * scale);
    hist[b]!++;
  }
  const target = Math.min(values.length - 1, Math.floor(q * values.length));
  let seen = 0;
  for (let b = 0; b < BINS; b++) {
    seen += hist[b]!;
    if (seen > target) return min + b / scale;
  }
  return max;
}

/* ---------- Comparing ---------- */

export interface LookDistance {
  /** Colour difference (about 0–60; under 10 looks alike). */
  colour: number;
  /** Texture difference, 0–1 (under 0.12 looks alike). */
  texture: number;
  /** 0–1, higher is closer. */
  score: number;
}

const toward = (from: LookColour[], to: LookColour[]) =>
  from.reduce((s, c) => s + c.weight * Math.min(...to.map((d) => colourDiff(c.lab, d.lab))), 0);

export function compareLooks(a: Look, b: Look): LookDistance {
  const main = colourDiff(a.colours[0]!.lab, b.colours[0]!.lab);
  const palette = (toward(a.colours, b.colours) + toward(b.colours, a.colours)) / 2;
  const colour = 0.5 * main + 0.5 * palette;
  const texture =
    (Math.abs(a.contrast - b.contrast) + Math.abs(a.lines - b.lines) + Math.abs(a.grain - b.grain)) / 3;
  const score = 0.7 * Math.exp(-colour / 18) + 0.3 * (1 - Math.min(1, texture * 2));
  return { colour, texture, score };
}

export const SIMILAR_COLOUR = 10;
export const SIMILAR_PATTERN = 0.12;

export interface LookCandidate<T> {
  item: T;
  look: Look;
  source: LookSource;
}

export interface RankedLook<T> extends LookCandidate<T>, LookDistance {
  similarColour: boolean;
  similarPattern: boolean;
}

/**
 * Ranks candidates by score. A look made from a colour name alone is less certain than one from a texture or a
 * drawing of the product, so its score counts at 92%.
 */
export function rankLooks<T>(query: Look, candidates: LookCandidate<T>[], limit = 12): RankedLook<T>[] {
  return candidates
    .map((c) => {
      const d = compareLooks(query, c.look);
      return {
        ...c,
        ...d,
        score: c.source === 'description' ? d.score * 0.92 : d.score,
        similarColour: d.colour < SIMILAR_COLOUR,
        similarPattern: d.texture < SIMILAR_PATTERN,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

/* ---------- Naming ---------- */

export type ColourWord =
  'white' | 'cream' | 'beige' | 'grey' | 'black' | 'brown' | 'red' | 'yellow' | 'green' | 'blue' | 'purple';
export type Tone = 'light' | 'dark' | null;

/** A plain-language name for a colour: "light grey", "dark green". */
export function nameColour(lab: Lab): { colour: ColourWord; tone: Tone } {
  const [L, a, b] = lab;
  const C = Math.hypot(a, b);
  const hue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  const tone: Tone = L > 72 ? 'light' : L < 38 ? 'dark' : null;
  if (C < 7) {
    if (L > 88) return { colour: 'white', tone: null };
    if (L < 22) return { colour: 'black', tone: null };
    return { colour: 'grey', tone };
  }
  if (hue >= 40 && hue < 100) {
    if (L > 82 && C < 22) return { colour: 'cream', tone: null };
    if (C > 35 && L > 60 && hue >= 70) return { colour: 'yellow', tone: null };
    if (L >= 55 && C < 35) return { colour: 'beige', tone: L > 80 ? 'light' : null };
    return { colour: 'brown', tone: L < 38 ? 'dark' : L > 60 ? 'light' : null };
  }
  if (hue < 40 || hue >= 345) {
    if (C < 25 && L > 55) return { colour: 'beige', tone: null };
    if (L < 55 && C < 40) return { colour: 'brown', tone };
    return { colour: 'red', tone };
  }
  if (hue < 200) return { colour: 'green', tone };
  if (hue < 290) return { colour: 'blue', tone };
  return { colour: 'purple', tone };
}

export type PatternWord = 'calm' | 'lined' | 'speckled' | 'busy';

/**
 * A plain-language name for the texture. Coarse on purpose: at photo detail, a plain tile and a subtle marble or
 * stone look alike, so they are both "calm".
 */
export function namePattern(look: Look): PatternWord {
  // Strongly one-way texture is grain or ribbing even when it is high in contrast.
  if (look.grain > 0.7) return 'lined';
  if (look.contrast >= 0.6 || look.lines >= 0.6) return 'busy';
  if (look.grain > 0.45) return 'lined';
  if (look.contrast < 0.1 && look.lines < 0.1) return 'calm';
  return 'speckled';
}

/* ---------- Products described only in words ---------- */

const WORDS: [RegExp, string, string][] = [
  [/white|সাদা|snow|ivory white/, '#F4F4F1', '#D6D8DA'],
  [/cream|ivory|ক্রিম|off.?white/, '#EFE6D2', '#D4C7A8'],
  [/beige|sand|বেইজ|almond|camel/, '#D9C7A7', '#B8A07A'],
  [/grey|gray|silver|ধূসর|ছাই|ash|cement/, '#A3A7AB', '#7E848C'],
  [/black|charcoal|কালো|anthracite|graphite/, '#2E3135', '#55595F'],
  [/brown|wood|walnut|oak|teak|বাদামি|কাঠ|chocolate|coffee/, '#8C6A4F', '#6B4E38'],
  [/terracotta|red|rust|লাল|brick/, '#A0563F', '#7A3E2C'],
  [/yellow|gold|হলুদ|mustard/, '#E3C770', '#B89A3E'],
  [/green|সবুজ|olive|sage|emerald/, '#6F9A78', '#4E7357'],
  [/blue|navy|নীল|teal|aqua/, '#5B7FA6', '#3E5C80'],
];

const PATTERN_WORDS: [RegExp, Swatch['pattern']][] = [
  [/marble|statuario|carrara|onyx|calacatta|vein/, 'marble'],
  [/wood|timber|plank|oak|walnut|teak/, 'wood'],
  [/terrazzo/, 'terrazzo'],
  [/mosaic|hexagon|penny/, 'mosaic'],
  [/brick|subway|metro/, 'brick'],
  [/concrete|cement|industrial/, 'concrete'],
  [/stone|granite|slate|travertine|sandstone|limestone/, 'stone'],
  [/plain|solid|matt|matte|glossy|polished|satin/, 'plain'],
];

function mix(hex: string, toward: number, amount: number) {
  const c = parseHex(hex)!;
  return rgbHex(...(c.map((v) => v + (toward - v) * amount) as [number, number, number]));
}

/**
 * A swatch to draw for a product known only by its colour and pattern words (live products have no colour data).
 * Null when no colour word is recognised: such a product cannot be compared.
 */
export function swatchFromWords(colour: string | null, pattern: string | null): Swatch | null {
  const c = (colour ?? '').toLowerCase();
  const hit = WORDS.find(([re]) => re.test(c));
  if (!hit) return null;
  let [, base, accent] = hit;
  if (/light|pale|হালকা/.test(c)) {
    base = mix(base, 255, 0.4);
    accent = mix(accent, 255, 0.3);
  } else if (/dark|deep|গাঢ়/.test(c)) {
    base = mix(base, 0, 0.35);
    accent = mix(accent, 0, 0.3);
  }
  const p = `${pattern ?? ''} ${c}`.toLowerCase();
  const kind = PATTERN_WORDS.find(([re]) => re.test(p))?.[1] ?? 'plain';
  return { base, accent, pattern: kind };
}
