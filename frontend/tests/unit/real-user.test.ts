import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Mixed mode: sign-in on the real backend, the rest on the mock API.
let authReal = true;
vi.mock('@/services/real/config', async (orig) => ({
  ...(await orig<typeof import('@/services/real/config')>()),
  isReal: (area: string) => area === 'auth' && authReal,
}));

import { realUser } from '@/mocks/real-user';
import { getDb, resetDb } from '@/mocks/db';
import { setRealProfile, setToken } from '@/services/real/token';

const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '');
const jwt = (claims: object) => `${b64({ alg: 'HS256' })}.${b64(claims)}.sig`;
const inAWeek = () => Math.floor(Date.now() / 1000) + 7 * 86_400;

describe('mock stand-in for the real signed-in user', () => {
  beforeEach(() => {
    authReal = true;
    resetDb();
  });
  afterEach(() => setToken(null));

  it('gives a real customer their own empty mock account, the same one each time', () => {
    setToken(jwt({ sub: 7, roles: ['CUSTOMER'], exp: inAWeek() }));
    setRealProfile({ name: 'Rafi', email: 'rafi@example.test' });
    const u = realUser()!;
    expect(u).toMatchObject({ id: 'real-7', name: 'Rafi', email: 'rafi@example.test', status: 'active' });
    expect(u.roles).toEqual([{ role: 'customer', status: 'approved' }]);
    expect(realUser()).toBe(u);
    expect(getDb().users.filter((x) => x.id === 'real-7')).toHaveLength(1);
    // No demo data belongs to the stand-in.
    expect(getDb().rfqs.some((r) => (r as { customerId?: string }).customerId === 'real-7')).toBe(false);
  });

  it('is nobody when signed out, when the token has expired, or when sign-in is not real', () => {
    expect(realUser()).toBeNull();
    setToken(jwt({ sub: 7, roles: ['CUSTOMER'], exp: Math.floor(Date.now() / 1000) - 60 }));
    expect(realUser()).toBeNull();
    setToken(jwt({ sub: 7, roles: ['CUSTOMER'], exp: inAWeek() }));
    authReal = false;
    expect(realUser()).toBeNull();
  });
});
