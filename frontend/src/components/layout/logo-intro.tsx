'use client';
import * as React from 'react';

/** Once-per-session opening logo animation (≤1.4s, skippable, reduced-motion safe, never blocks LCP content underneath). */
export function LogoIntro() {
  const [show, setShow] = React.useState(false);
  const [in_, setIn] = React.useState(false);
  React.useEffect(() => {
    try {
      if (sessionStorage.getItem('dt-intro-seen') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      sessionStorage.setItem('dt-intro-seen', '1');
    } catch { return; }
    setShow(true);
    const a = requestAnimationFrame(() => setIn(true));
    const t = setTimeout(() => setShow(false), 1400);
    const skip = () => setShow(false);
    addEventListener('keydown', skip, { once: true });
    return () => { cancelAnimationFrame(a); clearTimeout(t); removeEventListener('keydown', skip); };
  }, []);
  if (!show) return null;
  return (
    <button type="button" aria-label="Skip intro" onClick={() => setShow(false)}
      className="fixed inset-0 z-[90] grid place-items-center bg-[#0B1F44] transition-opacity duration-500"
      style={{ opacity: in_ ? 1 : 0 }}>
      <span className="flex flex-col items-center gap-3 px-6 transition-all duration-700"
        style={{ opacity: in_ ? 1 : 0, transform: in_ ? 'translateY(0) scale(1)' : 'translateY(14px) scale(.94)' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/digitiles-logo-reversed.svg" alt="DigiTiles" width={774} height={240} className="w-[min(78vw,420px)]" />
        <span className="text-xs font-bold tracking-[0.28em] text-white/80">BUILD SMARTER. LIVE BETTER.</span>
      </span>
    </button>
  );
}
