import { z, type ZodTypeAny } from 'zod';
import { ApiErrorBody, type ErrorCode, type LocalizedText } from '@/contracts';

export const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || '/mock-api';
export const USE_MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS !== 'false';

export class ApiError extends Error {
  constructor(
    public code: ErrorCode,
    public status: number,
    public text: LocalizedText,
    public details?: Record<string, unknown>,
  ) {
    super(text.en);
    this.name = 'ApiError';
  }
}

type Query = Record<string, string | number | boolean | string[] | undefined | null>;
export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Query;
  idempotencyKey?: string;
  cookie?: string;
  /** A binary body (e.g. a photo) sent as-is instead of JSON. */
  rawBody?: Blob;
}

export function buildQuery(q?: Query) {
  if (!q) return '';
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    if (v === undefined || v === null || v === '' || v === false) continue;
    if (Array.isArray(v)) v.forEach((x) => sp.append(k, x));
    else sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

let mockReady: Promise<void> | null = null;
/** The browser waits for the MSW worker before the first request (set by MockProvider). */
export function setMockReady(p: Promise<void>) {
  mockReady = p;
}

export const newIdempotencyKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;

/** Every API call goes through here. Responses are parsed with their Zod contract; a mismatch is an error state. */
/** Build-time only: lets scripts/generate-openapi.ts record every call the services make. */
type Recorder = (call: { path: string; schema: ZodTypeAny; method: string; hasBody: boolean }) => void;
let recorder: Recorder | null = null;
export const recordApiCalls = (r: Recorder | null) => {
  recorder = r;
};

export async function api<S extends ZodTypeAny>(
  path: string,
  schema: S,
  opts: RequestOptions = {},
): Promise<z.output<S>> {
  if (recorder) {
    recorder({
      path,
      schema,
      method: opts.method ?? 'GET',
      hasBody: opts.body !== undefined || opts.rawBody !== undefined,
    });
    return undefined as z.output<S>;
  }
  const url = `${API_BASE}/v1${path}${buildQuery(opts.query)}`;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.rawBody) headers['Content-Type'] = opts.rawBody.type || 'application/octet-stream';
  else if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey;
  const init: RequestInit = {
    method: opts.method ?? 'GET',
    headers,
    credentials: 'include',
    body: opts.rawBody ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
  };

  let res: Response;
  try {
    if (typeof window === 'undefined') {
      if (opts.cookie) headers.cookie = opts.cookie;
      if (USE_MOCKS) {
        const { dispatchMock } = await import('@/mocks/server-dispatch');
        res = await dispatchMock(new Request(new URL(url, 'http://localhost'), init));
      } else {
        res = await fetch(url, { ...init, next: { revalidate: 60 } } as RequestInit);
      }
    } else {
      // Never hang (e.g. AI assistant) if the MSW worker fails/slow: server /mock-api route answers anyway.
      if (USE_MOCKS && mockReady) await Promise.race([mockReady.catch(() => undefined), new Promise((r) => setTimeout(r, 2000))]);
      res = await fetch(url, init);
    }
  } catch {
    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    throw new ApiError(
      offline ? 'OFFLINE' : 'SERVER_ERROR',
      0,
      offline
        ? { bn: 'ইন্টারনেট সংযোগ নেই।', en: 'You are offline.' }
        : { bn: 'সার্ভারের সাথে সংযোগ করা যায়নি।', en: 'Could not reach the server.' },
    );
  }

  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const parsed = ApiErrorBody.safeParse(json);
    if (parsed.success)
      throw new ApiError(parsed.data.code, res.status, parsed.data.message, parsed.data.details);
    throw new ApiError(res.status === 404 ? 'NOT_FOUND' : 'SERVER_ERROR', res.status, {
      bn: 'অপ্রত্যাশিত ত্রুটি।',
      en: 'Unexpected error.',
    });
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    if (process.env.NODE_ENV !== 'production')
      console.error('[contract mismatch]', path, parsed.error.issues.slice(0, 5));
    throw new ApiError(
      'CONTRACT_MISMATCH',
      res.status,
      {
        bn: 'সার্ভারের উত্তর প্রত্যাশিত গঠনের সাথে মেলেনি।',
        en: 'The server response did not match the expected contract.',
      },
      { issues: parsed.error.issues.slice(0, 5) },
    );
  }
  return parsed.data;
}

export const OkSchema = z.object({ ok: z.literal(true) }).passthrough();
export const items = <T extends z.ZodTypeAny>(s: T) => z.object({ items: z.array(s) });
