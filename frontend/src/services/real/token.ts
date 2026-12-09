import { TOKEN_KEY } from './config';

/**
 * The backend issues a 7-day JWT and expects `Authorization: Bearer <token>`. It is kept in localStorage
 * (the backend sets no cookie). Server-rendered pages only call public catalog endpoints, so they need no token.
 */
export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage blocked: the user simply has to sign in again on reload */
  }
}

/** Reads the `exp` claim (seconds) without verifying the signature; the backend verifies on every call. */
export function tokenExpiry(token: string): number | null {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { exp?: number };
    return typeof json.exp === 'number' ? json.exp * 1000 : null;
  } catch {
    return null;
  }
}
