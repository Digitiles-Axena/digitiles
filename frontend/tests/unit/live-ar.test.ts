import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkLiveAr, grantedFeatures, requestArSession, sessionInit, startErrorOf } from '@/lib/live-ar';

const env = (over: { onLine?: boolean; secure?: boolean; xr?: unknown } = {}) => ({
  navigator: { onLine: over.onLine ?? true, xr: over.xr as never },
  isSecureContext: over.secure ?? true,
});
const xrSupporting = (ok: boolean | Error) => ({
  isSessionSupported: vi.fn(async () => {
    if (ok instanceof Error) throw ok;
    return ok;
  }),
});

afterEach(() => vi.unstubAllEnvs());

describe('live AR checks', () => {
  it('runs the checks in order and never guesses from the user agent', async () => {
    expect(await checkLiveAr(env({ onLine: false, xr: xrSupporting(true) }))).toBe('offline');
    expect(await checkLiveAr(env({ secure: false, xr: xrSupporting(true) }))).toBe('insecure');
    expect(await checkLiveAr(env({}))).toBe('unsupported');
    expect(await checkLiveAr(env({ xr: xrSupporting(false) }))).toBe('unsupported');
    expect(await checkLiveAr(env({ xr: xrSupporting(new Error('x')) }))).toBe('unsupported');
    const xr = xrSupporting(true);
    expect(await checkLiveAr(env({ xr }))).toBe('ready');
    expect(xr.isSessionSupported).toHaveBeenCalledWith('immersive-ar');
  });

  it('can be switched off with NEXT_PUBLIC_ENABLE_LIVE_AR=false', async () => {
    vi.stubEnv('NEXT_PUBLIC_ENABLE_LIVE_AR', 'false');
    expect(await checkLiveAr(env({ xr: xrSupporting(true) }))).toBe('disabled');
  });
});

describe('session request', () => {
  const overlay = {} as Element;

  it('requires hit-test only; the rest is optional', () => {
    const init = sessionInit(overlay);
    expect(init.requiredFeatures).toEqual(['hit-test']);
    expect(init.optionalFeatures).toEqual(
      expect.arrayContaining([
        'local-floor',
        'dom-overlay',
        'light-estimation',
        'depth-sensing',
        'camera-access',
        'anchors',
      ]),
    );
    expect(init.domOverlay?.root).toBe(overlay);
    expect(init.depthSensing?.usagePreference).toEqual(['cpu-optimized']);
  });

  it('retries with the required feature only, but not after a refusal', async () => {
    const session = {} as XRSession;
    const requestSession = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('bad depth options'))
      .mockResolvedValueOnce(session);
    expect(await requestArSession({ requestSession }, overlay)).toBe(session);
    expect(requestSession.mock.calls[1]![1].optionalFeatures).toEqual(['local-floor', 'dom-overlay']);

    const denied = new DOMException('no', 'NotAllowedError');
    const refuse = vi.fn().mockRejectedValue(denied);
    await expect(requestArSession({ requestSession: refuse }, overlay)).rejects.toBe(denied);
    expect(refuse).toHaveBeenCalledTimes(1);
    expect(startErrorOf(denied)).toBe('denied');
    expect(startErrorOf(new Error('x'))).toBe('failed');
  });

  it('reads what the browser granted (CPU depth only)', () => {
    const f = grantedFeatures({
      enabledFeatures: ['hit-test', 'dom-overlay', 'depth-sensing', 'camera-access'],
      depthUsage: 'gpu-optimized',
    });
    expect(f).toMatchObject({
      domOverlay: true,
      cameraAccess: true,
      depth: false,
      anchors: false,
      localFloor: false,
    });
    expect(grantedFeatures({ enabledFeatures: ['depth-sensing'], depthUsage: 'cpu-optimized' }).depth).toBe(
      true,
    );
    expect(grantedFeatures({ enabledFeatures: undefined }).domOverlay).toBe(false);
  });
});
