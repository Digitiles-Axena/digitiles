/**
 * Anonymous visualizer analytics: which products were tried, saved, shared, quoted or added to the cart from the
 * visualizer. Each event carries a random id for this browser tab session and a product id — never the user, the
 * room, the photo or the design. Each (event, product) is sent at most once per session, so counts read as
 * "sessions that …". Nothing is sent when the browser asks not to be tracked (Do Not Track, Global Privacy Control)
 * or when NEXT_PUBLIC_VIZ_ANALYTICS is "off".
 */
import type { VizEventType } from '@/contracts';
import { API_BASE } from '@/services/http';
import { REAL_API_URL, isReal } from '@/services/real/config';

const SESSION_KEY = 'dt-viz-session';
const SENT_KEY = 'dt-viz-sent';
const FLUSH_MS = 3000;
const MAX_BATCH = 50;

type Queued = { type: VizEventType; productId: string | null };

let queue: Queued[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let listening = false;

function enabled(): boolean {
  if (typeof window === 'undefined') return false;
  if (process.env.NEXT_PUBLIC_VIZ_ANALYTICS === 'off') return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.doNotTrack !== '1' && nav.globalPrivacyControl !== true;
}

function store(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** A random id for this tab session (22 URL-safe characters). Not stored beyond the session. */
export function sessionHash(): string {
  const s = store();
  const old = s?.getItem(SESSION_KEY);
  if (old && /^[A-Za-z0-9_-]{16,64}$/.test(old)) return old;
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const id = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  s?.setItem(SESSION_KEY, id);
  return id;
}

function sentSet(): Set<string> {
  try {
    return new Set(JSON.parse(store()?.getItem(SENT_KEY) ?? '[]') as string[]);
  } catch {
    return new Set();
  }
}

function endpoint(): string {
  return isReal('visualizer') ? `${REAL_API_URL}/api/visualizer/events` : `${API_BASE}/v1/visualizer/events`;
}

/** Backend product ids are numbers; other ids (e.g. not yet live) are sent without a product. */
function wireId(id: string | null): string | number | null {
  if (id === null) return null;
  if (!isReal('visualizer')) return id;
  const n = Number(id);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/** Sends what is queued. Text body: no CORS preflight, and `keepalive` lets it finish while the page closes. */
export function flushVizEvents(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  while (queue.length) {
    const batch = queue.slice(0, MAX_BATCH);
    queue = queue.slice(MAX_BATCH);
    const body = JSON.stringify({
      sessionHash: sessionHash(),
      events: batch.map((e) => ({ type: e.type, productId: wireId(e.productId) })),
    });
    void fetch(endpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body,
      keepalive: true,
      credentials: 'omit',
    }).catch(() => undefined); // analytics must never get in the customer's way
  }
}

/** Records that these products were tried/saved/shared/quoted/added to the cart in the visualizer. */
export function trackViz(type: VizEventType, productIds: readonly (string | null | undefined)[]): void {
  if (!enabled()) return;
  const sent = sentSet();
  let added = false;
  for (const id of new Set(productIds)) {
    if (!id) continue;
    const key = `${type}:${id}`;
    if (sent.has(key)) continue;
    sent.add(key);
    queue.push({ type, productId: id });
    added = true;
  }
  if (!added) return;
  store()?.setItem(SENT_KEY, JSON.stringify([...sent]));
  if (!listening) {
    listening = true;
    window.addEventListener('pagehide', flushVizEvents);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') flushVizEvents();
    });
  }
  if (!timer) timer = setTimeout(flushVizEvents, FLUSH_MS);
}

/** Tests only. */
export function _resetVizEvents(): void {
  queue = [];
  if (timer) clearTimeout(timer);
  timer = null;
}
