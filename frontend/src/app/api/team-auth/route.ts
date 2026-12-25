import { memoryTeamStore, teamAuthAction, TeamAuthError, type TeamRecord, type TeamStore } from '@/lib/team-auth-server';
import { SESSION_COOKIE } from '@/lib/team-auth-shared';

/**
 * Server-only team sign-in (see lib/team-auth-server.ts). Deliberately outside
 * /mock-api so the MSW service worker never intercepts it: every device talks
 * to the same shared store. Lightweight imports only — this route must not
 * pull in the mock fixtures/seed (Worker CPU limit, Error 1102).
 */
export const dynamic = 'force-dynamic';

const memory = memoryTeamStore(
  ((globalThis as Record<string, unknown>).__dtTeamAuth ??= new Map<string, TeamRecord>()) as Map<string, TeamRecord>,
);

async function store(): Promise<TeamStore> {
  try {
    const { getCloudflareContext } = await import('@opennextjs/cloudflare');
    const kv = (getCloudflareContext().env as Record<string, unknown>).TEAM_AUTH as
      | { get(key: string): Promise<string | null>; put(key: string, value: string): Promise<void> }
      | undefined;
    if (kv) {
      return {
        get: async (email) => {
          const raw = await kv.get(`team:${email}`);
          return raw ? (JSON.parse(raw) as TeamRecord) : null;
        },
        put: async (record) => kv.put(`team:${record.email}`, JSON.stringify(record)),
      };
    }
  } catch {
    /* local dev / tests: memory fallback */
  }
  return memory;
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    const result = await teamAuthAction(await store(), String(body.action ?? ''), body);
    return Response.json(result.body, {
      status: result.status,
      headers: result.cookie
        ? { 'set-cookie': `${SESSION_COOKIE}=${encodeURIComponent(result.cookie)}; Path=/; SameSite=Lax; Max-Age=${8 * 3600}` }
        : undefined,
    });
  } catch (e) {
    if (e instanceof TeamAuthError)
      return Response.json({ code: e.code, message: { bn: e.bn, en: e.en } }, { status: e.status });
    console.error('[team-auth]', e);
    return Response.json(
      { code: 'SERVER_ERROR', message: { bn: 'সার্ভারে সমস্যা হয়েছে।', en: 'Something went wrong on the server.' } },
      { status: 500 },
    );
  }
}
