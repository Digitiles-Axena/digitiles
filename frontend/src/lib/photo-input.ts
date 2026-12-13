/**
 * Room photos for photo mode: read the lens focal length from EXIF (as a number only), redraw the photo on a
 * canvas as a JPEG of at most 2048 px (which drops EXIF, GPS and every other tag), and check it for darkness and
 * blur. Nothing here leaves the device.
 */
import { UPLOAD_LIMITS } from '@/contracts/forms';

export const PHOTO_MAX_SIDE = 2048;
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export interface PreparedPhoto {
  blob: Blob;
  url: string;
  width: number;
  height: number;
  /** 35 mm-equivalent focal length from EXIF, when the camera recorded it. */
  focal35: number | null;
  warnings: PhotoWarning[];
  /** Blurred linear luminance, small (≤ 256 px on the long side), rows from the top. */
  shade: ShadeMap;
}

export type PhotoWarning = 'dark' | 'blurry';

export interface ShadeMap {
  width: number;
  height: number;
  /** Linear luminance 0..1, row-major from the top-left. */
  data: Float32Array;
}

export type PhotoError = 'type' | 'size' | 'decode';

export class PhotoInputError extends Error {
  constructor(public code: PhotoError) {
    super(code);
  }
}

/**
 * The 35 mm-equivalent focal length (EXIF tag 0xA405) of a JPEG, or null. Only this number is read; the rest of
 * the metadata is ignored and later dropped by re-encoding.
 */
export function readFocal35(buf: ArrayBuffer): number | null {
  const v = new DataView(buf);
  if (v.byteLength < 4 || v.getUint16(0) !== 0xffd8) return null;
  let off = 2;
  while (off + 4 <= v.byteLength) {
    if (v.getUint8(off) !== 0xff) return null;
    const marker = v.getUint8(off + 1);
    if (marker === 0xda || marker === 0xd9) return null; // start of image data: no EXIF before it
    const len = v.getUint16(off + 2);
    if (marker === 0xe1 && len >= 8 && off + 10 <= v.byteLength) {
      const isExif = v.getUint32(off + 4) === 0x45786966 && v.getUint16(off + 8) === 0; // "Exif\0\0"
      if (isExif) return focalFromTiff(v, off + 10, Math.min(v.byteLength, off + 2 + len));
    }
    off += 2 + len;
  }
  return null;
}

function focalFromTiff(v: DataView, tiff: number, end: number): number | null {
  if (tiff + 8 > end) return null;
  const order = v.getUint16(tiff);
  if (order !== 0x4949 && order !== 0x4d4d) return null;
  const le = order === 0x4949;
  const u16 = (o: number) => (o + 2 <= end ? v.getUint16(o, le) : NaN);
  const u32 = (o: number) => (o + 4 <= end ? v.getUint32(o, le) : NaN);
  const findTag = (ifd: number, tag: number): number | null => {
    const n = u16(ifd);
    if (!Number.isFinite(n) || n > 500) return null;
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12;
      if (u16(e) === tag) return e;
    }
    return null;
  };
  const ifd0 = tiff + u32(tiff + 4);
  if (!Number.isFinite(ifd0)) return null;
  const exifPtr = findTag(ifd0, 0x8769);
  if (exifPtr === null) return null;
  const exifIfd = tiff + u32(exifPtr + 8);
  if (!Number.isFinite(exifIfd)) return null;
  const e = findTag(exifIfd, 0xa405);
  if (e === null) return null;
  const type = u16(e + 2);
  const value = type === 3 ? u16(e + 8) : type === 4 ? u32(e + 8) : NaN;
  return Number.isFinite(value) && value >= 8 && value <= 400 ? value : null;
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** Linear luminance (0..1) of RGBA pixels. */
export function luminance(rgba: Uint8ClampedArray | Uint8Array, count: number): Float32Array {
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const r = toLinear(rgba[i * 4]! / 255);
    const g = toLinear(rgba[i * 4 + 1]! / 255);
    const b = toLinear(rgba[i * 4 + 2]! / 255);
    out[i] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  return out;
}

/** Box blur, three passes (close to a Gaussian), radius in pixels. */
export function blur(src: Float32Array, w: number, h: number, radius: number): Float32Array {
  let a = src.slice();
  let b = new Float32Array(a.length);
  const r = Math.max(1, Math.round(radius));
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let s = 0;
        let n = 0;
        for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) {
          s += a[y * w + k]!;
          n++;
        }
        b[y * w + x] = s / n;
      }
    }
    [a, b] = [b, a];
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) {
        let s = 0;
        let n = 0;
        for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) {
          s += a[k * w + x]!;
          n++;
        }
        b[y * w + x] = s / n;
      }
    }
    [a, b] = [b, a];
  }
  return a;
}

/**
 * Darkness and blur checks on a grey image (sRGB-encoded values 0..255): mean brightness, and the variance of the
 * Laplacian (low for blurred photos). Both are hints only; the customer can carry on.
 */
export function photoWarnings(grey: Float32Array, w: number, h: number): PhotoWarning[] {
  let sum = 0;
  for (let i = 0; i < grey.length; i++) sum += grey[i]!;
  const mean = sum / grey.length;
  let m = 0;
  let m2 = 0;
  let n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const l = grey[i - 1]! + grey[i + 1]! + grey[i - w]! + grey[i + w]! - 4 * grey[i]!;
      m += l;
      m2 += l * l;
      n++;
    }
  }
  const variance = n > 0 ? m2 / n - (m / n) ** 2 : 0;
  const out: PhotoWarning[] = [];
  if (mean < 50) out.push('dark');
  if (variance < 12) out.push('blurry');
  return out;
}

function canvasOf(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const fit = (w: number, h: number, max: number) => {
  const k = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
};

/** Validates, re-encodes and analyses a photo chosen by the customer. */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) throw new PhotoInputError('type');
  if (file.size > UPLOAD_LIMITS.maxBytes) throw new PhotoInputError('size');
  const buf = await file.arrayBuffer();
  const focal35 = file.type === 'image/jpeg' ? readFocal35(buf) : null;
  let bitmap: ImageBitmap;
  try {
    // Browsers apply the EXIF orientation by default; say so for older ones.
    bitmap = await createImageBitmap(new Blob([buf], { type: file.type }), {
      imageOrientation: 'from-image',
    });
  } catch {
    throw new PhotoInputError('decode');
  }
  const { width, height } = fit(bitmap.width, bitmap.height, PHOTO_MAX_SIDE);
  const canvas = canvasOf(width, height);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
  if (!blob) throw new PhotoInputError('decode');

  // Analysis on small copies.
  const a = fit(width, height, 512);
  const ac = canvasOf(a.width, a.height);
  const actx = ac.getContext('2d', { willReadFrequently: true })!;
  actx.drawImage(canvas, 0, 0, a.width, a.height);
  const px = actx.getImageData(0, 0, a.width, a.height).data;
  const grey = new Float32Array(a.width * a.height);
  for (let i = 0; i < grey.length; i++)
    grey[i] = 0.299 * px[i * 4]! + 0.587 * px[i * 4 + 1]! + 0.114 * px[i * 4 + 2]!;
  const warnings = photoWarnings(grey, a.width, a.height);

  const s = fit(width, height, 256);
  const sc = canvasOf(s.width, s.height);
  const sctx = sc.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(canvas, 0, 0, s.width, s.height);
  const lum = luminance(sctx.getImageData(0, 0, s.width, s.height).data, s.width * s.height);
  // About 3% of the long side: keeps soft shadows and light falloff, drops the old tile pattern.
  const shade = {
    width: s.width,
    height: s.height,
    data: blur(lum, s.width, s.height, Math.max(s.width, s.height) * 0.03),
  };

  return { blob, url: URL.createObjectURL(blob), width, height, focal35, warnings, shade };
}

/**
 * Mean of the shade map inside an outline given in photo pixels (photo size w × h), and inside `mask` when given
 * (a detected area, any size).
 */
export function meanShade(
  shade: ShadeMap,
  outline: readonly (readonly [number, number])[],
  w: number,
  h: number,
  mask?: { width: number; height: number; data: Uint8Array } | null,
) {
  if (outline.length < 3) return 0;
  const sx = shade.width / w;
  const sy = shade.height / h;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [, y] of outline) {
    minY = Math.min(minY, y * sy);
    maxY = Math.max(maxY, y * sy);
  }
  let sum = 0;
  let n = 0;
  // Scanline fill: for each row centre, the crossings of the outline.
  for (let row = Math.max(0, Math.floor(minY)); row < Math.min(shade.height, Math.ceil(maxY)); row++) {
    const y = row + 0.5;
    const xs: number[] = [];
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [x1, y1] = [outline[i]![0] * sx, outline[i]![1] * sy];
      const [x2, y2] = [outline[j]![0] * sx, outline[j]![1] * sy];
      if (y1 > y !== y2 > y) xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (
        let col = Math.max(0, Math.ceil(xs[k]! - 0.5));
        col < Math.min(shade.width, xs[k + 1]! - 0.5);
        col++
      ) {
        if (mask) {
          const mx = Math.min(mask.width - 1, Math.floor(((col + 0.5) / shade.width) * mask.width));
          const my = Math.min(mask.height - 1, Math.floor(((row + 0.5) / shade.height) * mask.height));
          if (!mask.data[my * mask.width + mx]) continue;
        }
        sum += shade.data[row * shade.width + col]!;
        n++;
      }
    }
  }
  return n > 0 ? sum / n : 0;
}
