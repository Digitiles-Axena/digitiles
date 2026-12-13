/** Encodes a canvas as a JPEG blob. */
export async function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', quality));
  if (!blob) throw new Error('encode');
  return blob;
}

/** Calls `fn` until it returns a value (the 3D view mounts lazily), up to `timeoutMs`. */
export async function whenReady<T>(fn: () => T | null | undefined, timeoutMs = 4000): Promise<T | null> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() >= end) return null;
    await new Promise((r) => setTimeout(r, 100));
  }
}

/**
 * Layers drawn at width × height with a white caption band underneath (first line in bold): the downloaded and
 * saved pictures name the products and say whether the textures are the real products.
 */
export function captionedCanvas(
  layers: CanvasImageSource[],
  width: number,
  height: number,
  lines: string[],
): HTMLCanvasElement {
  const fs = Math.round(Math.max(14, width / 70));
  const pad = Math.round(fs * 0.7);
  const band = Math.round(lines.length * fs * 1.45 + pad * 2);
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height + band;
  const ctx = out.getContext('2d')!;
  for (const l of layers) ctx.drawImage(l, 0, 0, width, height);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, height, width, band);
  ctx.fillStyle = '#172033';
  ctx.textBaseline = 'top';
  const family = getComputedStyle(document.body).fontFamily || 'sans-serif';
  lines.forEach((line, i) => {
    ctx.font = `${i === 0 ? '600 ' : ''}${fs}px ${family}`;
    ctx.fillText(line, pad, height + pad + i * fs * 1.45, width - pad * 2);
  });
  return out;
}
