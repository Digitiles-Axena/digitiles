'use client';
/**
 * Marks drawn over the room photo: the floor rectangle's corners with a perspective grid, a highlighted edge for
 * the scale step, and editable surface outlines with wall foot lines. Coordinates are photo pixels.
 * Handles move by dragging, or with the arrow keys when focused (Shift = 10 px); outline points can be added on
 * an edge's middle handle and removed with Delete.
 */
import * as React from 'react';
import { useTranslations } from 'next-intl';
import type { Pt } from '@/domain/homography';
import type { BinaryMask } from '@/domain/masks';
import type { WallBase } from '@/domain/pose';
import { cn } from '@/lib/utils';

const CORNERS = ['corner1', 'corner2', 'corner3', 'corner4'] as const;

type Drag =
  { kind: 'corner'; i: number } | { kind: 'point'; i: number } | { kind: 'base'; end: 'p1' | 'p2' } | null;

export interface PhotoOverlayProps {
  width: number;
  height: number;
  /** Floor corners (editable when onQuad is given). */
  quad?: Pt[];
  onQuad?: (q: Pt[]) => void;
  quadValid?: boolean;
  grid?: [Pt, Pt][];
  /** Detected floor: the grid is drawn clearly on it and only faintly elsewhere (furniture, walls). */
  gridMask?: BinaryMask;
  edge?: [Pt, Pt] | null;
  outline?: Pt[] | null;
  outlineValid?: boolean;
  onOutline?: (o: Pt[]) => void;
  selectedPoint?: number | null;
  onSelectPoint?: (i: number | null) => void;
  base?: WallBase | null;
  onBase?: (b: WallBase) => void;
}

/** A mask as an image URL: white where set, transparent elsewhere (for an SVG luminance mask). */
function useMaskUrl(mask: BinaryMask | undefined) {
  const [url, setUrl] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!mask) return setUrl(null);
    const c = document.createElement('canvas');
    c.width = mask.width;
    c.height = mask.height;
    const ctx = c.getContext('2d');
    if (!ctx) return setUrl(null);
    const img = ctx.createImageData(mask.width, mask.height);
    for (let i = 0; i < mask.data.length; i++) {
      if (!mask.data[i]) continue;
      img.data.fill(255, i * 4, i * 4 + 4);
    }
    ctx.putImageData(img, 0, 0);
    setUrl(c.toDataURL());
  }, [mask]);
  return url;
}

const ARROWS: Record<string, Pt> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export function PhotoOverlay(props: PhotoOverlayProps) {
  const { width: w, height: h, quad, onQuad, grid, edge, outline, onOutline, base, onBase } = props;
  const t = useTranslations();
  const svgRef = React.useRef<SVGSVGElement>(null);
  const [drag, setDrag] = React.useState<Drag>(null);
  const gridMaskUrl = useMaskUrl(grid ? props.gridMask : undefined);
  const gridMaskId = React.useId();
  // Photo pixels per screen pixel, so handles keep a finger-friendly size on any photo.
  const [k, setK] = React.useState(1);
  React.useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const update = () => setK(w / Math.max(1, el.clientWidth));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [w]);
  const r = 9 * k;
  const hit = 22 * k;
  const stroke = 2 * k;

  const clamp = (p: Pt): Pt => [Math.min(Math.max(p[0], 0), w), Math.min(Math.max(p[1], 0), h)];
  const toPhoto = (e: React.PointerEvent): Pt => {
    const rect = svgRef.current!.getBoundingClientRect();
    return clamp([((e.clientX - rect.left) / rect.width) * w, ((e.clientY - rect.top) / rect.height) * h]);
  };
  const apply = (d: NonNullable<Drag>, p: Pt) => {
    if (d.kind === 'corner' && quad && onQuad) onQuad(quad.map((x, j) => (j === d.i ? p : x)));
    if (d.kind === 'point' && outline && onOutline) onOutline(outline.map((x, j) => (j === d.i ? p : x)));
    if (d.kind === 'base' && base && onBase) onBase({ ...base, [d.end]: p });
  };
  const start = (d: NonNullable<Drag>) => (e: React.PointerEvent) => {
    e.preventDefault();
    svgRef.current?.setPointerCapture(e.pointerId);
    setDrag(d);
    if (d.kind === 'point') props.onSelectPoint?.(d.i);
  };
  const keys = (d: NonNullable<Drag>, p: Pt) => (e: React.KeyboardEvent) => {
    const a = ARROWS[e.key];
    if (a) {
      e.preventDefault();
      const s = (e.shiftKey ? 10 : 1) * Math.max(1, Math.round(k));
      apply(d, clamp([p[0] + a[0] * s, p[1] + a[1] * s]));
      return;
    }
    if (
      d.kind === 'point' &&
      (e.key === 'Delete' || e.key === 'Backspace') &&
      outline &&
      outline.length > 3
    ) {
      e.preventDefault();
      onOutline?.(outline.filter((_, j) => j !== d.i));
      props.onSelectPoint?.(null);
    }
  };

  const handle = (
    key: string,
    p: Pt,
    d: NonNullable<Drag>,
    label: string,
    shape: 'circle' | 'square',
    selected = false,
  ) => (
    <g key={key}>
      <circle cx={p[0]} cy={p[1]} r={hit} className="cursor-grab fill-transparent" onPointerDown={start(d)} />
      {shape === 'circle' ? (
        <circle
          cx={p[0]}
          cy={p[1]}
          r={r}
          tabIndex={0}
          role="button"
          aria-label={label}
          className={cn(
            'cursor-grab stroke-primary outline-none focus-visible:stroke-[#F59E0B]',
            selected ? 'fill-primary' : 'fill-card',
          )}
          strokeWidth={stroke * 1.5}
          onPointerDown={start(d)}
          onFocus={() => d.kind === 'point' && props.onSelectPoint?.(d.i)}
          onKeyDown={keys(d, p)}
        />
      ) : (
        <rect
          x={p[0] - r}
          y={p[1] - r}
          width={r * 2}
          height={r * 2}
          tabIndex={0}
          role="button"
          aria-label={label}
          className="cursor-grab fill-[#F59E0B] stroke-card outline-none focus-visible:stroke-primary"
          strokeWidth={stroke * 1.5}
          onPointerDown={start(d)}
          onKeyDown={keys(d, p)}
        />
      )}
    </g>
  );

  const poly = (pts: Pt[]) => pts.map((p) => p.join(',')).join(' ');

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${w} ${h}`}
      className="absolute inset-0 size-full touch-none select-none"
      onPointerMove={(e) => drag && apply(drag, toPhoto(e))}
      onPointerUp={() => setDrag(null)}
      onPointerCancel={() => setDrag(null)}
    >
      {grid && gridMaskUrl && (
        <defs>
          <mask id={gridMaskId} maskUnits="userSpaceOnUse" x={0} y={0} width={w} height={h}>
            <image href={gridMaskUrl} x={0} y={0} width={w} height={h} preserveAspectRatio="none" />
          </mask>
        </defs>
      )}
      {grid && gridMaskUrl && (
        <g className="stroke-white" strokeWidth={stroke * 0.6} opacity={0.15} data-testid="grid-faint">
          {grid.map(([a, b], i) => (
            <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
          ))}
        </g>
      )}
      {grid && (
        <g
          className="stroke-white"
          strokeWidth={stroke * 0.6}
          opacity={0.75}
          mask={gridMaskUrl ? `url(#${gridMaskId})` : undefined}
        >
          {grid.map(([a, b], i) => (
            <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
          ))}
        </g>
      )}
      {quad && (
        <polygon
          points={poly(quad)}
          className={
            props.quadValid === false ? 'fill-danger/15 stroke-danger' : 'fill-primary/10 stroke-primary'
          }
          strokeWidth={stroke}
        />
      )}
      {edge && (
        <line
          x1={edge[0][0]}
          y1={edge[0][1]}
          x2={edge[1][0]}
          y2={edge[1][1]}
          className="stroke-[#F59E0B]"
          strokeWidth={stroke * 3}
          strokeLinecap="round"
        />
      )}
      {outline && outline.length > 0 && (
        <polygon
          points={poly(outline)}
          className={
            props.outlineValid === false ? 'fill-danger/20 stroke-danger' : 'fill-primary/15 stroke-primary'
          }
          strokeWidth={stroke}
          strokeDasharray={`${stroke * 4} ${stroke * 3}`}
        />
      )}
      {base && (
        <line
          x1={base.p1[0]}
          y1={base.p1[1]}
          x2={base.p2[0]}
          y2={base.p2[1]}
          className="stroke-[#F59E0B]"
          strokeWidth={stroke * 2}
        />
      )}
      {quad &&
        onQuad &&
        quad.map((p, i) =>
          handle(CORNERS[i]!, p, { kind: 'corner', i }, t(`vizPhoto.handles.${CORNERS[i]}`), 'circle'),
        )}
      {outline &&
        onOutline &&
        outline.map((p, i) => {
          const q = outline[(i + 1) % outline.length]!;
          const mid: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
          return (
            <g key={`m${i}`}>
              <circle
                cx={mid[0]}
                cy={mid[1]}
                r={r * 0.7}
                tabIndex={0}
                role="button"
                aria-label={t('vizPhoto.handles.addPoint', { n: i + 1 })}
                className="cursor-copy fill-card/80 stroke-primary outline-none focus-visible:stroke-[#F59E0B]"
                strokeWidth={stroke}
                strokeDasharray={`${stroke} ${stroke}`}
                onPointerDown={(e) => {
                  const next = [...outline.slice(0, i + 1), mid, ...outline.slice(i + 1)];
                  onOutline(next);
                  start({ kind: 'point', i: i + 1 })(e);
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return;
                  e.preventDefault();
                  onOutline([...outline.slice(0, i + 1), mid, ...outline.slice(i + 1)]);
                  props.onSelectPoint?.(i + 1);
                }}
              />
            </g>
          );
        })}
      {outline &&
        onOutline &&
        outline.map((p, i) =>
          handle(
            `p${i}`,
            p,
            { kind: 'point', i },
            t('vizPhoto.handles.point', { n: i + 1 }),
            'circle',
            props.selectedPoint === i,
          ),
        )}
      {base &&
        onBase &&
        (['p1', 'p2'] as const).map((end) =>
          handle(end, base[end], { kind: 'base', end }, t(`vizPhoto.handles.base.${end}`), 'square'),
        )}
    </svg>
  );
}
