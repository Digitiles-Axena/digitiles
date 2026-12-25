/**
 * Shared team auth: register/login/reset must agree across devices/browsers.
 * A "fresh browser context" is a new handler instance over the same store.
 */
import { describe, expect, it } from 'vitest';
import { memoryTeamStore, teamAuthAction, TeamAuthError, type TeamRecord } from '@/lib/team-auth-server';

const email = 'shahidlekhon06@gmail.com';

describe('team auth shared store', () => {
  it('register -> verify -> login from a fresh context with the same store', async () => {
    const backing = new Map<string, TeamRecord>();
    const reg = await teamAuthAction(memoryTeamStore(backing), 'register', {
      role: 'customer',
      name: 'Lekhon',
      identifier: email,
      district: 'dhaka',
      password: 'OwnPass2026x',
    });
    expect(reg.body.userId).toBe(`u-team-${email}`);
    const verify = await teamAuthAction(memoryTeamStore(backing), 'verify-otp', {
      userId: reg.body.userId,
      code: '123456',
    });
    expect(verify.cookie).toContain(`u-team-${email}|`);
    // Fresh browser/device: new store facade, same shared records.
    const login = await teamAuthAction(memoryTeamStore(backing), 'login', {
      identifier: email,
      password: 'OwnPass2026x',
    });
    expect((login.body.session as { user: { email: string } }).user.email).toBe(email);
    await expect(
      teamAuthAction(memoryTeamStore(backing), 'login', { identifier: email, password: 'wrong-password' }),
    ).rejects.toMatchObject({ status: 401 });
    await expect(
      teamAuthAction(memoryTeamStore(backing), 'register', {
        role: 'customer',
        name: 'Lekhon',
        identifier: email,
        password: 'AnotherPass1',
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('reset recovers a test-created account and the new password signs in fresh', async () => {
    const backing = new Map<string, TeamRecord>();
    await teamAuthAction(memoryTeamStore(backing), 'register', {
      role: 'customer',
      name: 'Lekhon',
      identifier: email,
      district: 'dhaka',
      password: 'TestCreated1',
    });
    const forgot = await teamAuthAction(memoryTeamStore(backing), 'forgot', { identifier: email });
    expect(forgot.body.demoCode).toBe('123456');
    await teamAuthAction(memoryTeamStore(backing), 'reset', {
      identifier: email,
      code: '123456',
      password: 'MyOwnPass2026',
    });
    const login = await teamAuthAction(memoryTeamStore(backing), 'login', {
      identifier: email,
      password: 'MyOwnPass2026',
    });
    expect(login.status).toBe(200);
    await expect(
      teamAuthAction(memoryTeamStore(backing), 'login', { identifier: email, password: 'TestCreated1' }),
    ).rejects.toBeInstanceOf(TeamAuthError);
  });

  it('reset also works when no record exists yet (owner sets first password)', async () => {
    const backing = new Map<string, TeamRecord>();
    await teamAuthAction(memoryTeamStore(backing), 'reset', {
      identifier: 'joyetamondal958@gmail.com',
      code: '123456',
      password: 'JoyetaOwn2026',
    });
    const login = await teamAuthAction(memoryTeamStore(backing), 'login', {
      identifier: 'joyetamondal958@gmail.com',
      password: 'JoyetaOwn2026',
    });
    expect(login.status).toBe(200);
  });

  it('non-team emails stay blocked everywhere', async () => {
    const store = memoryTeamStore();
    for (const [action, body] of [
      ['register', { role: 'customer', name: 'x', identifier: 'x@y.z', password: 'abcdefgh' }],
      ['login', { identifier: 'x@y.z', password: 'abcdefgh' }],
      ['forgot', { identifier: 'x@y.z' }],
      ['reset', { identifier: 'x@y.z', code: '123456', password: 'abcdefgh' }],
    ] as const) {
      await expect(teamAuthAction(store, action, body)).rejects.toMatchObject({ status: 403 });
    }
  });
});
