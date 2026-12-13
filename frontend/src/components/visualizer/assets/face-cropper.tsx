'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Crop, RotateCcw } from 'lucide-react';
import { isConvexQuad, type Pt } from '@/domain/homography';
import { cropFace, defaultQuad, loadImage } from '@/lib/image-crop';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/feedback';

export type CroppedFace = { blob: Blob; width: number; height: number; previewUrl: string };

const CORNERS = ['topLeft', 'topRight', 'bottomRight', 'bottomLeft'] as const;

/**
 * Marks the four corners of one tile face on an image (catalogue page or uploaded photo) and straightens it.
 * Corners move by dragging, or with the arrow keys when a corner has focus (Shift = 10 px).
 */
export function FaceCropper({
  src,
  widthMm,
  lengthMm,
  disabled,
  onAdd,
}: {
  src: string;
  widthMm: number;
  lengthMm: number;
  disabled?: boolean;
  onAdd: (face: CroppedFace) => void;
}) {
  const t = useTranslations();
  const svgRef = React.useRef<SVGSVGElement>(null);
  const [img, setImg] = React.useState<HTMLImageElement | null>(null);
  const [quad, setQuad] = React.useState<Pt[]>([]);
  const [drag, setDrag] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    let live = true;
    setImg(null);
    setError(null);
    loadImage(src)
      .then((i) => {
        if (!live) return;
        setImg(i);
        setQuad(defaultQuad(i.naturalWidth, i.naturalHeight));
      })
      .catch(() => live && setError(t('vizAssets.imageLoadFailed')));
    return () => {
      live = false;
    };
  }, [src, t]);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!img) return <div className="aspect-[4/3] animate-pulse rounded-ctl bg-fill-subtle" aria-busy />;

  const w = img.naturalWidth,
    h = img.naturalHeight;
  const r = Math.max(w, h) / 45;
  const valid = isConvexQuad(quad);
  const clamp = (p: Pt): Pt => [Math.min(Math.max(p[0], 0), w), Math.min(Math.max(p[1], 0), h)];
  const move = (i: number, p: Pt) => setQuad((q) => q.map((x, j) => (j === i ? clamp(p) : x)));
  const toImage = (e: React.PointerEvent): Pt => {
    const rect = svgRef.current!.getBoundingClientRect();
    return [((e.clientX - rect.left) / rect.width) * w, ((e.clientY - rect.top) / rect.height) * h];
  };

  const add = async () => {
    setBusy(true);
    setError(null);
    try {
      const face = await cropFace(img, quad, widthMm, lengthMm);
      onAdd({ ...face, previewUrl: URL.createObjectURL(face.blob) });
    } catch {
      setError(t('vizAssets.cropFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-text-muted">{t('vizAssets.cropHint')}</p>
      <div className="relative touch-none select-none overflow-hidden rounded-ctl border border-border bg-navy">
        {/* eslint-disable-next-line @next/next/no-img-element -- local catalogue page or blob: URL */}
        <img src={src} alt="" className="block h-auto w-full" draggable={false} />
        <svg
          ref={svgRef}
          viewBox={`0 0 ${w} ${h}`}
          className="absolute inset-0 h-full w-full"
          onPointerMove={(e) => drag !== null && move(drag, toImage(e))}
          onPointerUp={() => setDrag(null)}
          onPointerCancel={() => setDrag(null)}
        >
          <polygon
            points={quad.map((p) => p.join(',')).join(' ')}
            className={valid ? 'fill-primary/15 stroke-primary' : 'fill-danger/15 stroke-danger'}
            strokeWidth={r / 6}
          />
          {quad.map((p, i) => (
            <g key={CORNERS[i]}>
              <circle
                cx={p[0]}
                cy={p[1]}
                r={r * 1.8}
                className="cursor-grab fill-transparent"
                onPointerDown={(e) => {
                  (e.target as Element).setPointerCapture(e.pointerId);
                  setDrag(i);
                }}
              />
              <circle
                cx={p[0]}
                cy={p[1]}
                r={r}
                tabIndex={0}
                role="button"
                aria-label={t(`vizAssets.corner.${CORNERS[i]}`)}
                className="cursor-grab fill-card stroke-primary outline-none focus-visible:stroke-[6px]"
                strokeWidth={r / 4}
                onPointerDown={(e) => {
                  (e.target as Element).setPointerCapture(e.pointerId);
                  setDrag(i);
                }}
                onKeyDown={(e) => {
                  const step = e.shiftKey ? 10 : 1;
                  const d: Record<string, Pt> = {
                    ArrowLeft: [-step, 0],
                    ArrowRight: [step, 0],
                    ArrowUp: [0, -step],
                    ArrowDown: [0, step],
                  };
                  const delta = d[e.key];
                  if (!delta) return;
                  e.preventDefault();
                  move(i, [p[0] + delta[0], p[1] + delta[1]]);
                }}
              />
            </g>
          ))}
        </svg>
      </div>
      {!valid && <Alert tone="warning">{t('vizAssets.quadInvalid')}</Alert>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={add} loading={busy} disabled={disabled || !valid}>
          <Crop />
          {t('vizAssets.addFace')}
        </Button>
        <Button type="button" variant="secondary" onClick={() => setQuad(defaultQuad(w, h))}>
          <RotateCcw />
          {t('vizAssets.resetCorners')}
        </Button>
      </div>
    </div>
  );
}
