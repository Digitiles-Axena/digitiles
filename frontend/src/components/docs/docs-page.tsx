'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  API_TABLE,
  DOCS_SECTIONS,
  FEATURE_MATRIX,
  TEAM_MEMBERS,
  TEAM_NAME,
  docsToMarkdown,
  type DocsSection,
} from '@/lib/docs-content';
import {
  DOCS_ADMIN_STORAGE_KEY,
  docsGate,
  type DocsAccessConfig,
  type DocsAdminOverride,
} from '@/lib/docs-config';

const NAVY = '#0B1F44';
const TEAL = '#0F9D8F';
const ORANGE = '#F57C00';

function Diagram({ title, boxes }: { title: string; boxes: string[] }) {
  const w = 160;
  const gap = 28;
  const width = boxes.length * w + (boxes.length - 1) * gap;
  return (
    <figure className="my-4 overflow-x-auto" aria-label={title}>
      <svg viewBox={`0 0 ${width} 92`} className="min-w-[640px] w-full" role="img">
        {boxes.map((label, i) => {
          const x = i * (w + gap);
          const [head, ...rest] = label.split(' — ');
          return (
            <g key={label}>
              <rect x={x} y={16} width={w} height={60} rx={12} fill={i % 2 ? TEAL : NAVY} />
              <text x={x + w / 2} y={42} textAnchor="middle" fill="#fff" fontSize="14" fontWeight="700">{head}</text>
              <text x={x + w / 2} y={62} textAnchor="middle" fill="#fff" fontSize="11" opacity="0.85">{rest.join(' — ')}</text>
              {i < boxes.length - 1 && (
                <path d={`M ${x + w + 4} 46 L ${x + w + gap - 4} 46 M ${x + w + gap - 12} 39 L ${x + w + gap - 4} 46 L ${x + w + gap - 12} 53`} stroke={ORANGE} strokeWidth="3" fill="none" />
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="text-sm opacity-70">{title}</figcaption>
    </figure>
  );
}

function TeamGrid() {
  return (
    <div>
      <p className="mb-4 font-semibold" style={{ color: NAVY }}>{TEAM_NAME}</p>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-5">
        {TEAM_MEMBERS.map((m, i) => (
          <div key={`${m.name}-${i}`} className="rounded-2xl border p-4 text-center" style={{ borderColor: '#e5e7eb' }}>
            {m.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={m.photo} alt={m.name} className="mx-auto h-24 w-24 rounded-full object-cover" />
            ) : (
              <div
                aria-hidden
                className="mx-auto flex h-24 w-24 items-center justify-center rounded-full text-2xl font-bold text-white"
                style={{ background: `linear-gradient(135deg, ${NAVY}, ${TEAL})` }}
              >
                {m.name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('')}
              </div>
            )}
            <p className="mt-3 font-semibold leading-snug">{m.name}</p>
            <p className="mt-1 text-sm opacity-70">{m.role}</p>
            {m.email && <p className="mt-1 break-all text-sm" style={{ color: TEAL }}>{m.email}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

function SectionBody({ section }: { section: DocsSection }) {
  return (
    <>
      <p className="text-base leading-relaxed">{section.summary}</p>
      <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed">
        {section.bullets.map((b) => (
          <li key={b.slice(0, 48)}>{b}</li>
        ))}
      </ul>
      {section.id === 'team' && <div className="mt-5"><TeamGrid /></div>}
      {section.id === 'architecture' && (
        <Diagram title="Architecture: UI → API → Services → Database (+ AI service)" boxes={['UI — Next.js bn/en', 'API — Express + JWT', 'Services — roles, orders', 'Database — PostgreSQL', 'AI service — FastAPI']} />
      )}
      {section.id === 'data-flow' && (
        <Diagram title="Data flow: Input → Processing → AI → Output → Feedback" boxes={['Input — catalogue, orders', 'Processing — rules, pricing', 'AI — RAG, calculator', 'Output — quotes, answers', 'Feedback — ratings, analytics']} />
      )}
      {section.id === 'feature-matrix' && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b"><th className="py-2 pr-3">Feature</th><th className="py-2 pr-3">Status</th><th className="py-2">Note</th></tr></thead>
            <tbody>
              {FEATURE_MATRIX.map((f) => (
                <tr key={f.feature} className="border-b">
                  <td className="py-2 pr-3 font-medium">{f.feature}</td>
                  <td className="py-2 pr-3"><span className="rounded-full px-2 py-0.5 text-xs font-semibold text-white" style={{ background: f.status === 'Live' ? TEAL : f.status === 'Beta' ? ORANGE : NAVY }}>{f.status}</span></td>
                  <td className="py-2 opacity-80">{f.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {section.id === 'api-docs' && (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b"><th className="py-2 pr-3">Method</th><th className="py-2 pr-3">Path</th><th className="py-2 pr-3">Purpose</th><th className="py-2">Auth</th></tr></thead>
            <tbody>
              {API_TABLE.map((a) => (
                <tr key={a.path} className="border-b">
                  <td className="py-2 pr-3 font-semibold">{a.method}</td>
                  <td className="py-2 pr-3"><code>{a.path}</code></td>
                  <td className="py-2 pr-3">{a.purpose}</td>
                  <td className="py-2 opacity-80">{a.auth}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function DocsPage({ locale, serverConfig }: { locale: string; serverConfig: DocsAccessConfig }) {
  const bn = locale === 'bn';
  const [query, setQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [override, setOverride] = useState<DocsAdminOverride | null>(null);
  const [showAdmin, setShowAdmin] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DOCS_ADMIN_STORAGE_KEY);
      if (raw) setOverride(JSON.parse(raw) as DocsAdminOverride);
    } catch { /* preview override is optional */ }
  }, []);

  const effective: DocsAccessConfig = override ?? serverConfig;
  const gate = docsGate(effective);
  const previewBypass = override?.preview === true;
  const closed = gate !== 'open' && !previewBypass;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return DOCS_SECTIONS;
    return DOCS_SECTIONS.filter((s) =>
      [s.title, s.summary, ...s.bullets].join(' ').toLowerCase().includes(q),
    );
  }, [query]);

  function saveOverride(next: DocsAdminOverride | null) {
    setOverride(next);
    try {
      if (next) window.localStorage.setItem(DOCS_ADMIN_STORAGE_KEY, JSON.stringify(next));
      else window.localStorage.removeItem(DOCS_ADMIN_STORAGE_KEY);
    } catch { /* ignore */ }
  }

  function downloadMarkdown() {
    const blob = new Blob([docsToMarkdown()], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'digitiles-docs.md';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard unavailable */ }
  }

  if (closed) {
    return (
      <div className="container py-24 text-center">
        <p className="text-sm font-bold tracking-widest" style={{ color: ORANGE }}>403 · NOT AVAILABLE</p>
        <h1 className="mt-3 text-3xl font-extrabold" style={{ color: NAVY }}>
          {bn ? 'ডকুমেন্টেশন এখন পাওয়া যাচ্ছে না' : 'Documentation is not available right now'}
        </h1>
        <p className="mx-auto mt-3 max-w-xl opacity-80">
          {gate === 'disabled'
            ? 'The DigiTiles docs are currently switched off by the admin.'
            : `The public docs window is ${new Date(effective.start).toLocaleString()} → ${new Date(effective.end).toLocaleString()}.`}
        </p>
        <button type="button" onClick={() => setShowAdmin((v) => !v)} className="mt-6 rounded-full border px-4 py-2 text-sm font-semibold">
          Admin preview
        </button>
        {showAdmin && (
          <div className="mx-auto mt-4 max-w-md rounded-2xl border p-4 text-left text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={previewBypass}
                onChange={(e) => saveOverride({ ...effective, preview: e.target.checked })}
              />
              Preview bypass (this browser only)
            </label>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="container pb-20 pt-6">
      <style>{`@media print { header, footer, .docs-no-print { display: none !important; } .docs-section { break-inside: avoid; } }`}</style>

      <div className="rounded-3xl p-6 text-white md:p-10" style={{ background: `linear-gradient(135deg, ${NAVY}, #123a7a 60%, ${TEAL})` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/digitiles-logo-reversed.svg" alt="DigiTiles" className="h-10 w-auto" />
        <h1 className="mt-4 text-3xl font-extrabold leading-tight md:text-5xl">
          DigiTiles — {bn ? 'লাইভ ডকুমেন্টেশন ও পিচ ডেক' : 'Live Docs & Pitch Deck'}
        </h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed opacity-90 md:text-lg">
          Connected, AI-powered construction ecosystem for Bangladesh — construction materials and
          services, especially tiles and professionals. Understand the product in 2 minutes,
          evaluate the system in 10.
        </p>
        <div className="docs-no-print mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={downloadMarkdown} className="rounded-full bg-white px-4 py-2 text-sm font-bold" style={{ color: NAVY }}>
            Download Markdown
          </button>
          <button type="button" onClick={() => window.print()} className="rounded-full border border-white/60 px-4 py-2 text-sm font-bold text-white">
            Print / PDF
          </button>
          <button type="button" onClick={copyLink} className="rounded-full border border-white/60 px-4 py-2 text-sm font-bold text-white">
            {copied ? 'Link copied' : 'Copy shareable link'}
          </button>
          <button type="button" onClick={() => setShowAdmin((v) => !v)} className="rounded-full border border-white/60 px-4 py-2 text-sm font-bold text-white">
            Admin controls
          </button>
        </div>
        <p className="mt-4 text-sm opacity-80">
          Public window (when scheduling is enforced): {new Date(effective.start).toLocaleDateString()} → {new Date(effective.end).toLocaleDateString()} ·
          Status: {effective.enabled ? 'ON' : 'OFF'}{effective.enforceSchedule ? ' · schedule enforced' : ' · schedule not enforced'}
          {previewBypass ? ' · admin preview' : ''}
        </p>
      </div>

      {showAdmin && (
        <div className="docs-no-print mt-4 rounded-2xl border p-5 text-sm" style={{ borderColor: '#e5e7eb' }}>
          <h2 className="font-bold" style={{ color: NAVY }}>Admin — docs visibility & scheduling</h2>
          <p className="mt-1 opacity-80">
            Production control is via build env (NEXT_PUBLIC_DOCS_ENABLED, NEXT_PUBLIC_DOCS_ENFORCE_SCHEDULE,
            NEXT_PUBLIC_DOCS_START/END/YEAR) + redeploy. Controls below store a per-browser override to preview
            gate states instantly; they do not change what other visitors see. Backend-backed publishing is the
            documented next step (frontend/docs/DOCS_MODULE.md).
          </p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={effective.enabled} onChange={(e) => saveOverride({ ...effective, preview: previewBypass, enabled: e.target.checked })} />
              Visibility ON (public at /docs)
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={effective.enforceSchedule} onChange={(e) => saveOverride({ ...effective, preview: previewBypass, enforceSchedule: e.target.checked })} />
              Enforce schedule window
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={previewBypass} onChange={(e) => saveOverride({ ...effective, preview: e.target.checked })} />
              Admin preview bypass
            </label>
            <span />
            <label>
              Start
              <input type="datetime-local" className="mt-1 w-full rounded-lg border p-2" value={effective.start.slice(0, 16)} onChange={(e) => saveOverride({ ...effective, preview: previewBypass, start: new Date(e.target.value).toISOString() })} />
            </label>
            <label>
              End
              <input type="datetime-local" className="mt-1 w-full rounded-lg border p-2" value={effective.end.slice(0, 16)} onChange={(e) => saveOverride({ ...effective, preview: previewBypass, end: new Date(e.target.value).toISOString() })} />
            </label>
          </div>
          <button type="button" onClick={() => saveOverride(null)} className="mt-4 rounded-full border px-4 py-2 font-semibold">
            Reset to server config
          </button>
        </div>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-[260px_1fr]">
        <aside className="docs-no-print lg:sticky lg:top-24 lg:self-start">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={bn ? 'ডকসে খুঁজুন…' : 'Search docs…'}
            className="w-full rounded-full border px-4 py-2 text-sm"
            aria-label="Search docs"
          />
          {(['pitch', 'technical'] as const).map((group) => (
            <nav key={group} className="mt-5" aria-label={group}>
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: ORANGE }}>
                {group === 'pitch' ? 'Pitch Deck' : 'Technical Docs'}
              </p>
              <ul className="mt-2 space-y-1 text-sm">
                {visible.filter((s) => s.group === group).map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`} className="block rounded-lg px-2 py-1 hover:bg-black/5">{s.title}</a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
          {visible.length === 0 && <p className="mt-4 text-sm opacity-70">No sections match “{query}”.</p>}
        </aside>

        <div className="min-w-0 space-y-6">
          {visible.map((s) => (
            <section key={s.id} id={s.id} className="docs-section scroll-mt-24 rounded-3xl border p-6 md:p-8" style={{ borderColor: '#e5e7eb' }}>
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: s.group === 'pitch' ? ORANGE : TEAL }}>
                {s.group === 'pitch' ? 'Pitch Deck' : 'Technical Documentation'}
              </p>
              <h2 className="mt-1 text-2xl font-extrabold" style={{ color: NAVY }}>{s.title}</h2>
              <div className="mt-3">
                <SectionBody section={s} />
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
