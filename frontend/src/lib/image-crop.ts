import { faceOutputSize, solveHomography, applyHomography, type Pt } from '@/domain/homography';

/** Loads an image for pixel access. Same-origin or blob: URLs only (catalogue pages, local files). */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image could not be loaded'));
    img.src = src;
  });
}

/**
 * Straightens quad [TL, TR, BR, BL] (source pixels) into a width x height face using a homography and
 * bilinear sampling. Runs on the main thread: a 1024 px face takes well under a second on a mid-range phone.
 */
export function warpQuad(img: HTMLImageElement, quad: readonly Pt[], width: number, height: number) {
  const src = document.createElement('canvas');
  src.width = img.naturalWidth;
  src.height = img.naturalHeight;
  const sctx = src.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(img, 0, 0);
  const { data: s, width: sw, height: sh } = sctx.getImageData(0, 0, src.width, src.height);

  // Maps output pixels back to source pixels.
  const H = solveHomography(
    [
      [0, 0],
      [width, 0],
      [width, height],
      [0, height],
    ],
    quad,
  );
  if (!H) throw new Error('The four corners do not form a valid shape');

  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  const octx = out.getContext('2d')!;
  const dst = octx.createImageData(width, height);
  const d = dst.data;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [u, v] = applyHomography(H, [x + 0.5, y + 0.5]);
      const fx = Math.min(Math.max(u - 0.5, 0), sw - 1.001);
      const fy = Math.min(Math.max(v - 0.5, 0), sh - 1.001);
      const x0 = fx | 0,
        y0 = fy | 0;
      const ax = fx - x0,
        ay = fy - y0;
      const i00 = (y0 * sw + x0) * 4,
        i10 = i00 + 4,
        i01 = i00 + sw * 4,
        i11 = i01 + 4;
      const o = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) {
        const top = s[i00 + c]! * (1 - ax) + s[i10 + c]! * ax;
        const bottom = s[i01 + c]! * (1 - ax) + s[i11 + c]! * ax;
        d[o + c] = top * (1 - ay) + bottom * ay;
      }
      d[o + 3] = 255;
    }
  }
  octx.putImageData(dst, 0, 0);
  return out;
}

/** Encodes as WebP (quality 85), or JPEG where the browser cannot encode WebP (older Safari). */
export async function encodeFace(canvas: HTMLCanvasElement): Promise<Blob> {
  const as = (type: string, q: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, q));
  const webp = await as('image/webp', 0.85);
  if (webp && webp.type === 'image/webp') return webp;
  const jpeg = await as('image/jpeg', 0.9);
  if (!jpeg) throw new Error('The image could not be encoded');
  return jpeg;
}

/** Crops, straightens and encodes one tile face. */
export async function cropFace(
  img: HTMLImageElement,
  quad: readonly Pt[],
  widthMm: number,
  lengthMm: number,
) {
  const size = faceOutputSize(quad, widthMm, lengthMm);
  const canvas = warpQuad(img, quad, size.width, size.height);
  const blob = await encodeFace(canvas);
  return { blob, ...size };
}

/** Default quad: the image inset by 8% on every side. */
export function defaultQuad(w: number, h: number): Pt[] {
  const ix = w * 0.08,
    iy = h * 0.08;
  return [
    [ix, iy],
    [w - ix, iy],
    [w - ix, h - iy],
    [ix, h - iy],
  ];
}
