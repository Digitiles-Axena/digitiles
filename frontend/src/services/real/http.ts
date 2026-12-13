import { z, type ZodTypeAny } from 'zod';
import type { ErrorCode } from '@/contracts';
import { ApiError, buildQuery } from '../http';
import { REAL_API_URL } from './config';
import { getToken, setToken } from './token';

interface RealOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  /** Call needs a signed-in user. A 401 then clears the stored token and reports an expired session. */
  auth?: boolean;
  /** A binary body (e.g. a photo) sent as-is instead of JSON. */
  rawBody?: Blob;
}

const BN = {
  offline: 'ইন্টারনেট সংযোগ নেই।',
  unreachable: 'সার্ভারের সাথে সংযোগ করা যায়নি।',
  unexpected: 'অপ্রত্যাশিত ত্রুটি।',
  mismatch: 'সার্ভারের উত্তর প্রত্যাশিত গঠনের সাথে মেলেনি।',
  unauth: 'অনুগ্রহ করে সাইন ইন করুন।',
  expired: 'আপনার সেশনের মেয়াদ শেষ হয়েছে। আবার সাইন ইন করুন।',
  forbidden: 'এই কাজের অনুমতি আপনার নেই।',
  notFound: 'পাওয়া যায়নি।',
  conflict: 'এটি আগে থেকেই আছে বা আগেই প্রক্রিয়া হয়েছে।',
  rateLimited: 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
  invalid: 'ইনপুট সঠিক নয়।',
  server: 'কিছু ভুল হয়েছে। আবার চেষ্টা করুন।',
  notImplemented: 'এই সুবিধা এখনো চালু হয়নি।',
};

/** Backend errors are `{ error: "text" }` plus an HTTP status. Map them to the frontend's ApiError. */
export function mapBackendError(status: number, body: unknown, hadToken: boolean): ApiError {
  const en =
    body && typeof body === 'object' && typeof (body as { error?: unknown }).error === 'string'
      ? (body as { error: string }).error
      : null;
  const make = (code: ErrorCode, bn: string, fallbackEn: string) =>
    new ApiError(code, status, { bn, en: en ?? fallbackEn });
  switch (status) {
    case 400:
      return make('VALIDATION', BN.invalid, 'Invalid input.');
    case 401:
      return hadToken
        ? make('SESSION_EXPIRED', BN.expired, 'Your session has expired. Please sign in again.')
        : make('UNAUTHENTICATED', BN.unauth, 'Please sign in.');
    case 403:
      return make('PERMISSION_DENIED', BN.forbidden, 'You do not have permission to do this.');
    case 404:
      return make('NOT_FOUND', BN.notFound, 'Not found.');
    case 409:
      return make('CONFLICT', BN.conflict, 'Conflict.');
    case 429:
      return make('RATE_LIMITED', BN.rateLimited, 'Too many requests. Please try again later.');
    case 501:
      return make('SERVER_ERROR', BN.notImplemented, 'This is not available yet.');
    default:
      return make('SERVER_ERROR', BN.server, 'Something went wrong.');
  }
}

export const notImplemented = (what: string) =>
  new ApiError('SERVER_ERROR', 501, {
    bn: BN.notImplemented,
    en: `${what} is not available with the live backend yet.`,
  });

/**
 * Every real-backend call goes through here. Responses are parsed with a backend-shape Zod schema
 * (see ./schemas.ts); a mismatch is reported as CONTRACT_MISMATCH, like the mock path.
 */
export async function realApi<S extends ZodTypeAny>(
  path: string,
  schema: S,
  opts: RealOptions = {},
): Promise<z.output<S>> {
  const token = getToken();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.rawBody) headers['Content-Type'] = opts.rawBody.type || 'application/octet-stream';
  else if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const init: RequestInit = {
    method: opts.method ?? 'GET',
    headers,
    body: opts.rawBody ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
    // Never cache anything user-specific; public catalog reads may be cached briefly on the server.
    ...(token ? { cache: 'no-store' as const } : {}),
  };

  let res: Response;
  try {
    res = await fetch(`${REAL_API_URL}/api${path}${buildQuery(opts.query)}`, init);
  } catch {
    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    throw new ApiError(
      offline ? 'OFFLINE' : 'SERVER_ERROR',
      0,
      offline
        ? { bn: BN.offline, en: 'You are offline.' }
        : { bn: BN.unreachable, en: 'Could not reach the server.' },
    );
  }

  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && token && opts.auth !== false) setToken(null);
    throw mapBackendError(res.status, json, !!token);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    if (process.env.NODE_ENV !== 'production')
      console.error('[real-api contract mismatch]', path, parsed.error.issues.slice(0, 5));
    throw new ApiError(
      'CONTRACT_MISMATCH',
      res.status,
      { bn: BN.mismatch, en: 'The server response did not match the expected contract.' },
      { issues: parsed.error.issues.slice(0, 5) },
    );
  }
  return parsed.data;
}
