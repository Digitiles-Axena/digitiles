import * as React from 'react';
import type { Swatch } from '@/contracts';
import { cn } from '@/lib/utils';

/** Deterministic drawn tile/product visual. No photos are copied from anywhere (Section 1). */
function seeded(str: string) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export function TileSwatch({
  swatch,
  seed = 'x',
  className,
  grout = true,
  label,
  tileSize = 50,
}: {
  swatch: Swatch;
  seed?: string;
  className?: string;
  grout?: boolean;
  label?: string;
  tileSize?: number;
}) {
  const uid = React.useId().replace(/:/g, '');
  const r = seeded(seed + swatch.base + swatch.pattern);
  const { base, accent, pattern } = swatch;
  const W = 200,
    H = 150;
  const shapes: React.ReactNode[] = [];
  if (pattern === 'marble') {
    for (let i = 0; i < 6; i++) {
      const y = r() * H,
        d = `M -10 ${y} C ${50 + r() * 40} ${y + (r() - 0.5) * 80}, ${110 + r() * 40} ${y + (r() - 0.5) * 80}, ${W + 10} ${y + (r() - 0.5) * 60}`;
      shapes.push(
        <path
          key={i}
          d={d}
          stroke={accent}
          strokeWidth={0.6 + r() * 1.8}
          fill="none"
          opacity={0.35 + r() * 0.4}
        />,
      );
    }
  } else if (pattern === 'wood') {
    for (let i = 0; i < 5; i++)
      shapes.push(
        <rect
          key={`p${i}`}
          x={0}
          y={i * 30}
          width={W}
          height={30}
          fill={i % 2 ? accent : base}
          opacity={i % 2 ? 0.25 : 0}
        />,
      );
    for (let i = 0; i < 26; i++) {
      const y = r() * H;
      shapes.push(
        <path
          key={i}
          d={`M 0 ${y} Q ${W / 2} ${y + (r() - 0.5) * 8} ${W} ${y + (r() - 0.5) * 4}`}
          stroke={accent}
          strokeWidth={0.5 + r()}
          fill="none"
          opacity={0.4}
        />,
      );
    }
    for (let i = 1; i < 5; i++)
      shapes.push(
        <line key={`s${i}`} x1={0} x2={W} y1={i * 30} y2={i * 30} stroke={accent} strokeOpacity={0.6} />,
      );
  } else if (pattern === 'stone' || pattern === 'concrete') {
    const n = pattern === 'stone' ? 40 : 120;
    for (let i = 0; i < n; i++)
      shapes.push(
        <circle
          key={i}
          cx={r() * W}
          cy={r() * H}
          r={pattern === 'stone' ? 3 + r() * 14 : 0.6 + r() * 1.4}
          fill={accent}
          opacity={pattern === 'stone' ? 0.12 + r() * 0.18 : 0.35}
        />,
      );
  } else if (pattern === 'terrazzo') {
    const cols = [accent, '#172033', '#9C978E', '#168F82'];
    for (let i = 0; i < 70; i++) {
      const x = r() * W,
        y = r() * H,
        s = 2 + r() * 6;
      shapes.push(
        <polygon
          key={i}
          points={`${x},${y} ${x + s},${y + s * 0.4} ${x + s * 0.3},${y + s}`}
          fill={cols[i % 4]}
          opacity={0.75}
        />,
      );
    }
  } else if (pattern === 'mosaic') {
    const s = 16;
    for (let x = 0; x < W; x += s)
      for (let y = 0; y < H; y += s)
        shapes.push(
          <rect
            key={`${x}-${y}`}
            x={x + 1}
            y={y + 1}
            width={s - 2}
            height={s - 2}
            rx={2}
            fill={r() > 0.55 ? accent : base}
            opacity={0.6 + r() * 0.4}
          />,
        );
  } else if (pattern === 'brick') {
    const bw = 50,
      bh = 18;
    for (let row = 0; row * bh < H; row++)
      for (let x = row % 2 ? -bw / 2 : 0; x < W; x += bw)
        shapes.push(
          <rect
            key={`${row}-${x}`}
            x={x + 1.5}
            y={row * bh + 1.5}
            width={bw - 3}
            height={bh - 3}
            fill={r() > 0.5 ? base : accent}
          />,
        );
  } else if (pattern === 'powder') {
    shapes.push(
      <path
        key="bag"
        d="M60 30 h80 l10 95 a6 6 0 0 1 -6 6 h-88 a6 6 0 0 1 -6 -6 z"
        fill={accent}
        opacity={0.85}
      />,
    );
    shapes.push(<rect key="lbl" x={72} y={62} width={56} height={30} rx={3} fill="#fff" opacity={0.85} />);
    shapes.push(<rect key="ln" x={80} y={72} width={40} height={4} rx={2} fill={base} />);
  } else if (pattern === 'ceramic') {
    shapes.push(<rect key="g" x={0} y={0} width={W} height={H} fill={`url(#gl${uid})`} />);
  }
  const showGrid = grout && !['brick', 'mosaic', 'powder', 'wood'].includes(pattern);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      className={cn('block h-full w-full', className)}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <linearGradient id={`gl${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.55" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor={accent} stopOpacity="0.25" />
        </linearGradient>
        <pattern id={`gr${uid}`} width={tileSize} height={tileSize} patternUnits="userSpaceOnUse">
          <path
            d={`M ${tileSize} 0 L 0 0 0 ${tileSize}`}
            fill="none"
            stroke="#000"
            strokeOpacity="0.12"
            strokeWidth="1.2"
          />
        </pattern>
      </defs>
      <rect width={W} height={H} fill={pattern === 'brick' ? '#cfc6bd' : base} />
      {shapes}
      {showGrid && <rect width={W} height={H} fill={`url(#gr${uid})`} />}
    </svg>
  );
}
