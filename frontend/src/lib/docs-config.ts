/**
 * Live /docs access control.
 *
 * Production control is config/env driven (set in the Cloudflare build
 * environment, then redeploy — NEXT_PUBLIC_* values are inlined at build):
 *   NEXT_PUBLIC_DOCS_ENABLED=false            -> /docs shows "Not Available"
 *   NEXT_PUBLIC_DOCS_ENFORCE_SCHEDULE=true    -> only inside the window below
 *   NEXT_PUBLIC_DOCS_START / NEXT_PUBLIC_DOCS_END  ISO datetimes (override)
 *   NEXT_PUBLIC_DOCS_YEAR=2027                -> year for the default window
 *
 * Default public window: June 10 00:00 -> June 14 23:59 (Asia/Dhaka), using
 * the next occurrence when no year/start/end is configured.
 *
 * Schedule enforcement is OFF by default so the docs stay reachable for
 * judging/showcase outside that window; an admin turns it on with the env
 * flag above. The in-page admin panel additionally stores a per-browser
 * override (localStorage) for previewing the gate — that is a preview tool,
 * not server-side authorization. Real per-admin publishing needs the live
 * backend (main-admin only) and is documented in frontend/docs/DOCS_MODULE.md.
 */
export interface DocsAccessConfig {
  enabled: boolean;
  enforceSchedule: boolean;
  start: string; // ISO datetime
  end: string; // ISO datetime
}

function defaultWindow(now: Date): { start: string; end: string } {
  const configuredYear = Number(process.env.NEXT_PUBLIC_DOCS_YEAR);
  let year = Number.isFinite(configuredYear) && configuredYear > 2000 ? configuredYear : now.getFullYear();
  const make = (y: number) => ({
    start: `${y}-06-10T00:00:00+06:00`,
    end: `${y}-06-14T23:59:59+06:00`,
  });
  let window = make(year);
  if (!process.env.NEXT_PUBLIC_DOCS_YEAR && now.getTime() > new Date(window.end).getTime()) {
    year += 1;
    window = make(year);
  }
  return window;
}

export function getDocsAccessConfig(now: Date = new Date()): DocsAccessConfig {
  const fallback = defaultWindow(now);
  return {
    enabled: process.env.NEXT_PUBLIC_DOCS_ENABLED !== 'false',
    enforceSchedule: process.env.NEXT_PUBLIC_DOCS_ENFORCE_SCHEDULE === 'true',
    start: process.env.NEXT_PUBLIC_DOCS_START || fallback.start,
    end: process.env.NEXT_PUBLIC_DOCS_END || fallback.end,
  };
}

export type DocsGateReason = 'open' | 'disabled' | 'before-window' | 'after-window';

export function docsGate(config: DocsAccessConfig, now: Date = new Date()): DocsGateReason {
  if (!config.enabled) return 'disabled';
  if (!config.enforceSchedule) return 'open';
  const t = now.getTime();
  if (t < new Date(config.start).getTime()) return 'before-window';
  if (t > new Date(config.end).getTime()) return 'after-window';
  return 'open';
}

export const DOCS_ADMIN_STORAGE_KEY = 'digitiles-docs-admin-v1';

export interface DocsAdminOverride extends DocsAccessConfig {
  /** Admin preview bypass: show docs even when the gate is closed. */
  preview: boolean;
}
