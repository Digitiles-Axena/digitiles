/**
 * Drawn tile faces for products without an approved texture. No three.js here, so pages outside the visualizer
 * (image search) can draw the same faces.
 */
import type { Swatch } from '@/contracts';

function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function speckle(
  g: Ctx,
  r: () => number,
  w: number,
  h: number,
  colour: string,
  n: number,
  size: number,
  alpha: number,
) {
  g.fillStyle = colour;
  for (let i = 0; i < n; i++) {
    g.globalAlpha = alpha * (0.4 + r() * 0.6);
    const s = size * (0.4 + r());
    g.fillRect(r() * w, r() * h, s, s);
  }
  g.globalAlpha = 1;
}

/** Paints one illustrated face. Long side along x. Patterns echo the swatches used across the site. */
export function paintIllustration(g: Ctx, swatch: Swatch, seed: string, w: number, h: number) {
  const r = rng(seed + swatch.base + swatch.pattern);
  const { base, accent, pattern } = swatch;
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  const k = w / 1024;
  switch (pattern) {
    case 'marble': {
      speckle(g, r, w, h, accent, 600, 2 * k, 0.12);
      for (let i = 0; i < 7; i++) {
        g.strokeStyle = accent;
        g.globalAlpha = 0.25 + r() * 0.45;
        g.lineWidth = (0.8 + r() * 3.5) * k;
        g.beginPath();
        const y = r() * h;
        g.moveTo(-20, y);
        g.bezierCurveTo(
          w * (0.25 + r() * 0.2),
          y + (r() - 0.5) * h,
          w * (0.55 + r() * 0.2),
          y + (r() - 0.5) * h,
          w + 20,
          y + (r() - 0.5) * h * 0.6,
        );
        g.stroke();
      }
      g.globalAlpha = 1;
      break;
    }
    case 'wood': {
      for (let i = 0; i < 70; i++) {
        g.strokeStyle = accent;
        g.globalAlpha = 0.12 + r() * 0.3;
        g.lineWidth = (0.6 + r() * 2.5) * k;
        const y = r() * h;
        g.beginPath();
        g.moveTo(0, y);
        g.bezierCurveTo(
          w * 0.3,
          y + (r() - 0.5) * 14 * k,
          w * 0.7,
          y + (r() - 0.5) * 14 * k,
          w,
          y + (r() - 0.5) * 8 * k,
        );
        g.stroke();
      }
      g.globalAlpha = 0.35;
      g.fillStyle = accent;
      for (let i = 0; i < 2; i++) {
        g.beginPath();
        g.ellipse(r() * w, r() * h, (14 + r() * 20) * k, (5 + r() * 6) * k, 0, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
      break;
    }
    case 'stone':
    case 'concrete':
    case 'powder': {
      for (let i = 0; i < 14; i++) {
        const grad = g.createRadialGradient(r() * w, r() * h, 0, r() * w, r() * h, (80 + r() * 260) * k);
        grad.addColorStop(0, accent);
        grad.addColorStop(1, 'transparent');
        g.globalAlpha = 0.08 + r() * 0.12;
        g.fillStyle = grad;
        g.fillRect(0, 0, w, h);
      }
      g.globalAlpha = 1;
      speckle(g, r, w, h, accent, pattern === 'stone' ? 2500 : 4000, 2.2 * k, 0.3);
      speckle(g, r, w, h, '#ffffff', 900, 1.6 * k, 0.18);
      break;
    }
    case 'terrazzo': {
      speckle(g, r, w, h, accent, 900, 1.6 * k, 0.25);
      for (let i = 0; i < 160; i++) {
        g.fillStyle = r() > 0.5 ? accent : '#ffffff';
        g.globalAlpha = 0.5 + r() * 0.4;
        g.beginPath();
        const x = r() * w;
        const y = r() * h;
        const s = (4 + r() * 16) * k;
        g.moveTo(x, y);
        g.lineTo(x + s, y + s * r());
        g.lineTo(x + s * r(), y + s);
        g.closePath();
        g.fill();
      }
      g.globalAlpha = 1;
      break;
    }
    case 'mosaic': {
      const n = 8;
      const cw = w / n;
      const ch = h / Math.max(1, Math.round((h / w) * n));
      for (let x = 0; x < w; x += cw)
        for (let y = 0; y < h; y += ch) {
          g.fillStyle = r() > 0.5 ? accent : base;
          g.globalAlpha = 0.5 + r() * 0.5;
          g.fillRect(x + 3 * k, y + 3 * k, cw - 6 * k, ch - 6 * k);
        }
      g.globalAlpha = 1;
      break;
    }
    default: {
      // plain, ceramic, brick: a soft glaze variation.
      const grad = g.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, base);
      grad.addColorStop(0.5 + (r() - 0.5) * 0.3, accent);
      grad.addColorStop(1, base);
      g.globalAlpha = 0.18;
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
      g.globalAlpha = 1;
      speckle(g, r, w, h, accent, 500, 1.5 * k, 0.12);
    }
  }
}
