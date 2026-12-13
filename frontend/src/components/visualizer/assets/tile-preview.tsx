'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';

/**
 * A small wall of tiles (3 x 3) built from the face images with grout lines, to spot visible seams, logos or
 * colour differences before a texture is saved or approved. Faces are picked per tile as in the visualizer.
 */
export function TilePreview({
  faces,
  grout = '#9EA3A9',
  className,
}: {
  faces: { url: string; width: number; height: number }[];
  grout?: string;
  className?: string;
}) {
  const t = useTranslations();
  const ref = React.useRef<HTMLCanvasElement>(null);
  const key = faces.map((f) => f.url).join('|');

  React.useEffect(() => {
    const canvas = ref.current;
    if (!canvas || faces.length === 0) return;
    let live = true;
    const first = faces[0]!;
    const n = 3;
    const gap = 3;
    const tileW = 120;
    const tileH = Math.round((tileW * first.height) / first.width);
    canvas.width = n * tileW + (n + 1) * gap;
    canvas.height = n * tileH + (n + 1) * gap;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = grout;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const images = faces.map(
      (f) =>
        new Promise<HTMLImageElement>((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = f.url;
        }),
    );
    Promise.all(images)
      .then((loaded) => {
        if (!live) return;
        for (let y = 0; y < n; y++)
          for (let x = 0; x < n; x++) {
            // Same spread as the visualizer: neighbouring tiles rarely repeat a face.
            const img = loaded[(x * 7 + y * 13) % loaded.length]!;
            ctx.drawImage(img, gap + x * (tileW + gap), gap + y * (tileH + gap), tileW, tileH);
          }
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- redraw when the face list or grout changes
  }, [key, grout]);

  if (faces.length === 0) return null;
  return (
    <figure className={className}>
      <canvas ref={ref} className="h-auto w-full max-w-sm rounded-ctl border border-border" />
      <figcaption className="mt-1 text-sm text-text-muted">{t('vizAssets.previewCaption')}</figcaption>
    </figure>
  );
}
