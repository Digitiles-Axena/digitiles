/**
 * Security regression tests: a production build must not ship or accept demo credentials (VULN-01/02/03).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const CREDENTIALS = /demo1234|123456|@digitiles\.test/;

async function productionModules() {
  vi.resetModules();
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('NEXT_PUBLIC_DEMO_ACCOUNTS', '');
  vi.stubEnv('NEXT_PUBLIC_JUDGE_DEMO', 'false');
  vi.stubEnv('NEXT_PUBLIC_REAL_API_URL', '');
  return {
    demo: await import('@/lib/demo'),
    session: await import('@/mocks/session'),
    access: await import('@/lib/admin-access'),
    dispatch: (await import('@/mocks/server-dispatch')).dispatchMock,
  };
}

const post = (p: string, body: unknown, cookie?: string) =>
  new Request(`http://localhost/mock-api/v1${p}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('production build without demo accounts', () => {
  it('has no demo password or code', async () => {
    const { demo } = await productionModules();
    expect(demo.DEMO_ACCOUNTS).toBe(false);
    expect(demo.DEMO_PASSWORD).toBeNull();
    expect(demo.DEMO_CODE).toBeNull();
    expect(demo.DEMO_HINTS).toBeNull();
  });

  it('refuses the known admin credentials and every other sign-in route', async () => {
    const { dispatch } = await productionModules();
    const attempts = [
      post('/auth/login', { identifier: 'admin@digitiles.test', password: 'demo1234', admin: true }),
      post('/auth/login', { identifier: 'customer@digitiles.test', password: 'demo1234' }),
      post('/auth/demo-login', { userId: 'u-admin' }),
      post('/auth/register', { role: 'customer', name: 'x', identifier: 'x@y.z', password: 'abcdefgh' }),
      post('/auth/verify-otp', { userId: 'u-customer', code: '123456' }),
      post('/auth/forgot', { identifier: 'admin@digitiles.test' }),
      post('/auth/reset', { code: '123456', password: 'abcdefgh' }),
    ];
    for (const req of attempts) {
      const res = await dispatch(req);
      expect(res.status, req.url).toBe(403);
      expect(JSON.stringify(await res.json())).not.toMatch(CREDENTIALS);
    }
  });

  it('ignores a hand-written mock session cookie', async () => {
    const { session, dispatch } = await productionModules();
    const forged = `${session.SESSION_COOKIE}=${encodeURIComponent(`u-admin|${Date.now() + 3_600_000}|0|admin`)}`;
    expect(session.parseSession(`u-admin|${Date.now() + 3_600_000}|0|admin`)).toBeNull();
    const res = await dispatch(
      new Request('http://localhost/mock-api/v1/auth/session', { headers: { cookie: forged } }),
    );
    expect(await res.json()).toEqual({ session: null });
  });

  it('does not serve the admin console without the real backend', async () => {
    const { access } = await productionModules();
    expect(access.ADMIN_CONSOLE_AVAILABLE).toBe(false);
  });
});

describe('shipped texts', () => {
  it('contain no account, password or code', () => {
    const dir = path.resolve('src/messages');
    for (const f of ['bn.json', 'en.json', ...fs.readdirSync(path.join(dir, 'source')).map((x) => `source/${x}`)])
      expect(fs.readFileSync(path.join(dir, f), 'utf8'), f).not.toMatch(CREDENTIALS);
  });

  it('robots.txt does not name the admin console or the mock API', async () => {
    const robots = (await import('@/app/robots')).default();
    const text = JSON.stringify(robots);
    expect(text).not.toMatch(/admin|mock-api|design-preview|session-expired/);
  });
});

describe('production build with Judge Demo', () => {
  async function judgeModules() {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('NEXT_PUBLIC_DEMO_ACCOUNTS', '');
    vi.stubEnv('NEXT_PUBLIC_JUDGE_DEMO', 'true');
    vi.stubEnv('NEXT_PUBLIC_REAL_API_URL', '');
    return {
      demo: await import('@/lib/demo'),
      access: await import('@/lib/admin-access'),
      dispatch: (await import('@/mocks/server-dispatch')).dispatchMock,
    };
  }

  it('lets the five judge accounts sign in to their workspaces', async () => {
    const { dispatch } = await judgeModules();
    const cases: [string, boolean, string][] = [
      ['customer@digitiles.equisaas-bd.com', false, '/account'],
      ['dealer@digitiles.equisaas-bd.com', false, '/partner'],
      ['manager@digitiles.equisaas-bd.com', false, '/partner'],
      ['sylhet.dealer@digitiles.equisaas-bd.com', false, '/partner'],
    ];
    for (const [identifier, admin, redirectTo] of cases) {
      const res = await dispatch(post('/auth/login', { identifier, password: 'demo1234', admin }));
      expect(res.status, identifier).toBe(200);
      expect((await res.json()).redirectTo).toBe(redirectTo);
      expect(res.headers.get('set-cookie')).toContain('dt_mock_session=');
    }
    const adminRes = await dispatch(
      post('/auth/login', { identifier: 'admin@digitiles.equisaas-bd.com', password: 'demo1234', admin: true }),
    );
    expect(adminRes.status).toBe(200);
    const adminBody = await adminRes.json();
    expect(['/admin', '/admin/mfa']).toContain(adminBody.redirectTo);
  });

  it('still refuses non-judge demo accounts, registration and the dev panel', async () => {
    const { dispatch, access } = await judgeModules();
    expect(access.ADMIN_CONSOLE_AVAILABLE).toBe(true);
    const attempts = [
      post('/auth/login', { identifier: 'admin@digitiles.test', password: 'demo1234', admin: true }),
      post('/auth/login', { identifier: 'customer@digitiles.test', password: 'demo1234' }),
      post('/auth/login', { identifier: 'customer@digitiles.equisaas-bd.com', password: 'wrong-password' }),
      post('/auth/demo-login', { userId: 'u-judge-admin' }),
      post('/auth/register', { role: 'customer', name: 'x', identifier: 'x@y.z', password: 'abcdefgh' }),
      post('/auth/forgot', { identifier: 'admin@digitiles.equisaas-bd.com' }),
    ];
    for (const req of attempts) {
      const res = await dispatch(req);
      expect([401, 403], req.url).toContain(res.status);
    }
  });

  it('lets an allowlisted team email register, verify and sign in', async () => {
    const { dispatch } = await judgeModules();
    const reg = await dispatch(post('/auth/register', { role: 'customer', name: 'Joyeta Mondal', identifier: 'joyetamondal958@gmail.com', district: 'dhaka', password: 'TeamPass2026' }));
    expect(reg.status).toBe(200);
    const { userId } = await reg.json();
    const verify = await dispatch(post('/auth/verify-otp', { userId, code: '123456' }));
    expect(verify.status).toBe(200);
    const cookie = verify.headers.get('set-cookie') ?? '';
    // verify returns no set-cookie in mock dispatch; login must work and session must parse
    const login = await dispatch(post('/auth/login', { identifier: 'joyetamondal958@gmail.com', password: 'TeamPass2026' }));
    expect(login.status).toBe(200);
    const loginCookie = (login.headers.get('set-cookie') ?? '').split(';')[0];
    const sess = await dispatch(new Request('http://localhost/mock-api/v1/auth/session', { headers: { cookie: loginCookie } }));
    expect((await sess.json()).session?.user?.email).toBe('joyetamondal958@gmail.com');
  });
});
