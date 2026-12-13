'use client';
import * as React from 'react';
import { useTranslations } from 'next-intl';
import type { Frame } from '@/lib/image-look';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Keeps a square inside the picture. */
export function fitFrame(f: Frame, width: number, height: number): Frame {
  const size = clamp(f.size, 8, Math.min(width, height));
  return { size, x: clamp(f.x, 0, width - size), y: clamp(f.y, 0, height - size) };
}

/** The starting square: centred, 40% of the shorter side. */
export function initialFrame(width: number, height: number): Frame {
  const size = Math.min(width, height) * 0.4;
  return { size, x: (width - size) / 2, y: (height - size) / 2 };
}

/**
 * The customer's photo with a square to drag over the tile. Tapping the photo moves the square there; arrow keys
 * move it (Shift for bigger steps); the slider sets its size.
 */
export function FrameEditor({
  url,
  width,
  height,
  frame,
  onChange,
}: {
  url: string;
  width: number;
  height: number;
  frame: Frame;
  onChange: (f: Frame) => void;
}) {
  const t = useTranslations();
  const box = React.useRef<HTMLDivElement>(null);
  const drag = React.useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const short = Math.min(width, height);
  const scale = () => width / (box.current?.clientWidth || width);
  const set = (f: Frame) => onChange(fitFrame(f, width, height));

  const onSquareDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { px: e.clientX, py: e.clientY, x: frame.x, y: frame.y };
  };
  const onSquareMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const k = scale();
    set({ ...frame, x: d.x + (e.clientX - d.px) * k, y: d.y + (e.clientY - d.py) * k });
  };
  const onSquareUp = () => {
    drag.current = null;
  };
  const onPhotoDown = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    const k = scale();
    set({
      ...frame,
      x: (e.clientX - r.left) * k - frame.size / 2,
      y: (e.clientY - r.top) * k - frame.size / 2,
    });
  };
  const onKey = (e: React.KeyboardEvent) => {
    const step = short * (e.shiftKey ? 0.1 : 0.02);
    const move: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const m = move[e.key];
    if (!m) return;
    e.preventDefault();
    set({ ...frame, x: frame.x + m[0], y: frame.y + m[1] });
  };
  const onSize = (pct: number) => {
    const size = (short * pct) / 100;
    const cx = frame.x + frame.size / 2,
      cy = frame.y + frame.size / 2;
    set({ size, x: cx - size / 2, y: cy - size / 2 });
  };
  const pct = Math.round((frame.size / short) * 100);

  return (
    <div className="space-y-3">
      <div
        ref={box}
        className="relative mx-auto touch-none select-none overflow-hidden rounded-card border border-border bg-surface"
        style={{ aspectRatio: `${width} / ${height}`, width: `min(100%, calc(60vh * ${width / height}))` }}
        onPointerDown={onPhotoDown}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- local object URL, never uploaded */}
        <img
          src={url}
          alt={t('imageSearch.preview')}
          className="absolute inset-0 size-full"
          draggable={false}
        />
        <div
          role="button"
          tabIndex={0}
          aria-label={t('imageSearch.frameLabel')}
          data-testid="image-search-frame"
          className="absolute cursor-move rounded-sm border-2 border-white shadow-[0_0_0_9999px_rgba(15,23,42,0.45)] outline-none ring-primary ring-offset-2 focus-visible:ring-2"
          style={{
            left: `${(frame.x / width) * 100}%`,
            top: `${(frame.y / height) * 100}%`,
            width: `${(frame.size / width) * 100}%`,
            height: `${(frame.size / height) * 100}%`,
          }}
          onPointerDown={onSquareDown}
          onPointerMove={onSquareMove}
          onPointerUp={onSquareUp}
          onPointerCancel={onSquareUp}
          onKeyDown={onKey}
        />
      </div>
      <label className="flex items-center gap-3 text-sm">
        <span className="shrink-0 font-medium">{t('imageSearch.frameSize')}</span>
        <input
          type="range"
          min={10}
          max={100}
          value={pct}
          onChange={(e) => onSize(Number(e.target.value))}
          className="w-full accent-[rgb(var(--primary))]"
        />
      </label>
    </div>
  );
}
