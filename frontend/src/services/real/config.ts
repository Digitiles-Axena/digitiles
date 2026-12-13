/**
 * Real-API switch. The mock API stays the default; setting NEXT_PUBLIC_REAL_API_URL routes the listed
 * areas to the Express backend (documentation/api.md) while every other area keeps using the mocks.
 *
 * NEXT_PUBLIC_* values are inlined at build time: change them, then rebuild/redeploy.
 */
export type RealArea =
  | 'auth'
  | 'catalog'
  | 'role-applications'
  | 'partner-listings'
  | 'admin-catalog'
  | 'calculator'
  | 'visualizer'
  | 'cart';

export const REAL_API_URL = (process.env.NEXT_PUBLIC_REAL_API_URL ?? '').replace(/\/+$/, '');

const DEFAULT_AREAS: RealArea[] = [
  'auth',
  'catalog',
  'role-applications',
  'partner-listings',
  'admin-catalog',
  'calculator',
];

const configured = (process.env.NEXT_PUBLIC_REAL_AREAS ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

// 'visualizer' is opt-in (not in DEFAULT_AREAS): it needs a backend with the visualizer migration and R2 settings.
// 'cart' is opt-in too: cart, cash-on-delivery checkout and the order list on the backend. It needs 'catalog' live
// (the cart holds real products); order cancellation and problem reports stay unavailable until the backend has them.
const AREAS = new Set<string>(configured.length ? configured : DEFAULT_AREAS);

/** True when a backend URL is configured and the area is switched to it. */
export const isReal = (area: RealArea): boolean => REAL_API_URL !== '' && AREAS.has(area);

/** True when at least one area talks to the real backend (used to hide mock-only flows). */
export const anyReal = (): boolean => REAL_API_URL !== '' && AREAS.size > 0;

/** localStorage key for the backend's JWT. */
export const TOKEN_KEY = 'dt_token';
