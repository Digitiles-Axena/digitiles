import { describe, expect, it } from 'vitest';
import type { Pt } from '@/domain/homography';
import { focalPx, project, type Pose, type Vec3 } from '@/domain/pose';
import {
  PHOTO_SURFACES,
  autoFocal35,
  defaultOutline,
  lensFocal35,
  newSetup,
  sceneSurface,
  solveSetup,
  type PhotoSetup,
} from '@/domain/photo-scene';
import { surfaceQuantities, defaultDesign } from '@/domain/room';
import { blur, meanShade, photoWarnings, readFocal35 } from '@/lib/photo-input';

const W = 1600;
const H = 1200;

/** Synthetic camera at `eye` looking at `target`, focal length from a 35 mm equivalent. */
function camera(eye: Vec3, target: Vec3, f35 = 26): Pose {
  const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const n = (a: Vec3): Vec3 => {
    const l = Math.hypot(...a);
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  const z = n(sub(target, eye));
  const x = n(cross(z, [0, 1, 0]));
  const y = cross(z, x);
  const d = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return {
    K: { f: focalPx(W, H, f35), width: W, height: H },
    R: [...x, ...y, ...z],
    t: [-d(x, eye), -d(y, eye), -d(z, eye)],
    C: eye,
    a: 1,
    b: 1,
    fitError: 0,
  };
}

/** A 3.6 m × 3.0 m room photographed from near the front wall; the floor rectangle is the whole floor. */
function roomSetup(): { setup: PhotoSetup; truth: Pose } {
  const truth = camera([1.8, 1.5, 3.4], [1.8, 0.6, 0]);
  const quad = (
    [
      [0, 0, 0],
      [3.6, 0, 0],
      [3.6, 0, 3.0],
      [0, 0, 3.0],
    ] as Vec3[]
  ).map((w) => project(truth, w)!);
  const setup: PhotoSetup = { ...newSetup(W, H, 26), quad, scale: { edge: 'back', mm: 3600 } };
  return { setup, truth };
}

describe('photo scene', () => {
  it('uses the EXIF lens unless another lens is chosen, and estimates one from the corners', () => {
    const { setup } = roomSetup();
    expect(lensFocal35({ ...setup, lens: 'exif', focal35: 28 })).toBe(28);
    expect(lensFocal35({ ...setup, lens: 'exif', focal35: null })).toBe(26);
    expect(lensFocal35({ ...setup, lens: 'ultrawide', focal35: 28 })).toBe(13);
    expect(newSetup(W, H, null).lens).toBe('auto');
    expect(newSetup(W, H, 24).lens).toBe('exif');
    // A view looking straight at the back wall: its edges are parallel in the image, so the lens is unknown.
    expect(lensFocal35({ ...setup, lens: 'auto' })).toBe(26);
    expect(autoFocal35(setup)).toBeNull();
    // A turned view: the corners pin the lens down.
    const truth = camera([0.6, 1.5, 3.6], [2.6, 0.4, 0.6], 20);
    const quad = (
      [
        [0.5, 0, 0.4],
        [3.5, 0, 0.4],
        [3.5, 0, 2.4],
        [0.5, 0, 2.4],
      ] as Vec3[]
    ).map((w) => project(truth, w)!);
    expect(autoFocal35({ quad, width: W, height: H })).toBeCloseTo(20, 0);
  });

  it('solves to metres once the scale is set', () => {
    const { setup } = roomSetup();
    const pose = solveSetup(setup)!;
    expect(pose.a).toBeCloseTo(3.6, 6);
    expect(pose.b).toBeCloseTo(3.0, 6);
    expect(pose.C[1]).toBeCloseTo(1.5, 6);
    const unscaled = solveSetup({ ...setup, scale: null })!;
    expect(unscaled.a).toBeCloseTo(1, 9);
  });

  it('measures the floor and walls in true sizes, cut at a dado and the floor line', () => {
    const { setup } = roomSetup();
    const pose = solveSetup(setup)!;
    // Outline exactly the marked floor rectangle: 3.6 × 3.0 = 10.8 m².
    const floor = sceneSurface({ ...setup, outlines: { floor: setup.quad } }, pose, 'floor', null)!;
    expect(floor.areaM2).toBeCloseTo(10.8, 4);
    // Back wall outline: 3.6 m wide from 0.5 m below the floor to 2.7 m up, tiled to 1.2 m → 3.6 × 1.2.
    const wallPts = (
      [
        [0, -0.5, 0],
        [3.6, -0.5, 0],
        [3.6, 2.7, 0],
        [0, 2.7, 0],
      ] as Vec3[]
    ).map((w) => project(pose, w)!);
    const back = sceneSurface({ ...setup, outlines: { 'wall-0': wallPts } }, pose, 'wall-0', 1200)!;
    expect(back.areaM2).toBeCloseTo(3.6 * 1.2, 3);
    expect(back.frame.plane.n[2]).toBeCloseTo(1, 9);
  });

  it('gives every surface a usable default outline', () => {
    const { setup } = roomSetup();
    const pose = solveSetup(setup)!;
    for (const id of PHOTO_SURFACES) {
      const o = defaultOutline(setup, pose, id);
      expect(o.length).toBeGreaterThanOrEqual(3);
      for (const [x, y] of o) {
        expect(x).toBeGreaterThanOrEqual(-1e-6);
        expect(x).toBeLessThanOrEqual(W + 1e-6);
        expect(y).toBeGreaterThanOrEqual(-1e-6);
        expect(y).toBeLessThanOrEqual(H + 1e-6);
      }
      expect(sceneSurface(setup, pose, id, null)).not.toBeNull();
    }
    // The default floor reaches the bottom of the photo (the floor runs on towards the camera).
    expect(Math.max(...defaultOutline(setup, pose, 'floor').map((p) => p[1]))).toBeCloseTo(H, 3);
  });

  it('refuses an outline that crosses itself', () => {
    const { setup } = roomSetup();
    const pose = solveSetup(setup)!;
    const q = setup.quad;
    const bow: Pt[] = [q[0]!, q[2]!, q[1]!, q[3]!];
    expect(sceneSurface({ ...setup, outlines: { floor: bow } }, pose, 'floor', null)).toBeNull();
  });

  it('feeds measured areas into the shared quantity maths', () => {
    const d = defaultDesign('living', 'p1', null);
    const rows = surfaceQuantities(
      d,
      () => ({ id: 'p1', widthMm: 600, lengthMm: 600, coveragePerBoxSqft: 15.5, pricePerBox: 100000 }),
      (id) => (id === 'floor' ? 10 : 0),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.areaSqft).toBeCloseTo(107.64, 1);
  });
});

/** A minimal JPEG header with an EXIF block holding FocalLengthIn35mmFilm. */
function jpegWithFocal(f35: number, littleEndian = true): ArrayBuffer {
  const tiff = new DataView(new ArrayBuffer(44));
  const le = littleEndian;
  tiff.setUint16(0, le ? 0x4949 : 0x4d4d);
  tiff.setUint16(2, 42, le);
  tiff.setUint32(4, 8, le);
  tiff.setUint16(8, 1, le); // IFD0: one entry
  tiff.setUint16(10, 0x8769, le);
  tiff.setUint16(12, 4, le);
  tiff.setUint32(14, 1, le);
  tiff.setUint32(18, 26, le);
  tiff.setUint32(22, 0, le);
  tiff.setUint16(26, 1, le); // Exif IFD: one entry
  tiff.setUint16(28, 0xa405, le);
  tiff.setUint16(30, 3, le);
  tiff.setUint32(32, 1, le);
  tiff.setUint16(36, f35, le);
  tiff.setUint32(40, 0, le);
  const app1Len = 2 + 6 + 44;
  const out = new Uint8Array(2 + 2 + app1Len + 2);
  out.set([0xff, 0xd8, 0xff, 0xe1, app1Len >> 8, app1Len & 0xff], 0);
  out.set([0x45, 0x78, 0x69, 0x66, 0, 0], 6);
  out.set(new Uint8Array(tiff.buffer), 12);
  out.set([0xff, 0xda], 12 + 44);
  return out.buffer;
}

describe('photo input', () => {
  it('reads the 35 mm-equivalent focal length from EXIF, in either byte order', () => {
    expect(readFocal35(jpegWithFocal(26))).toBe(26);
    expect(readFocal35(jpegWithFocal(13, false))).toBe(13);
    expect(readFocal35(new Uint8Array([0xff, 0xd8, 0xff, 0xda]).buffer)).toBeNull();
    expect(readFocal35(new Uint8Array([0x89, 0x50, 0x4e, 0x47]).buffer)).toBeNull();
  });

  it('flags dark and blurred photos', () => {
    const w = 64;
    const h = 48;
    const sharp = new Float32Array(w * h).map((_, i) => ((((i % w) >> 2) + ((i / w) >> 2)) % 2 ? 230 : 40));
    expect(photoWarnings(sharp, w, h)).toEqual([]);
    const flat = new Float32Array(w * h).fill(120);
    expect(photoWarnings(flat, w, h)).toEqual(['blurry']);
    const dark = sharp.map((v) => v * 0.15);
    expect(photoWarnings(dark, w, h)).toContain('dark');
  });

  it('blurs without changing the mean, and averages light inside an outline', () => {
    const w = 40;
    const h = 30;
    const src = new Float32Array(w * h).map((_, i) => (i % w < 20 ? 0.1 : 0.5));
    const b = blur(src, w, h, 3);
    const mean = (a: Float32Array) => a.reduce((s, v) => s + v, 0) / a.length;
    expect(mean(b)).toBeCloseTo(mean(src), 2);
    const shade = { width: w, height: h, data: src };
    // Photo is 400 × 300: the left half is dark, the right half bright.
    const left: Pt[] = [
      [0, 0],
      [180, 0],
      [180, 300],
      [0, 300],
    ];
    expect(meanShade(shade, left, 400, 300)).toBeCloseTo(0.1, 6);
    const right: Pt[] = [
      [220, 0],
      [400, 0],
      [400, 300],
      [220, 300],
    ];
    expect(meanShade(shade, right, 400, 300)).toBeCloseTo(0.5, 6);
  });
});
