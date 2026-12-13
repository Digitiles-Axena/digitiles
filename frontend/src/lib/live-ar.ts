/**
 * Live AR availability and session start (documentation/visualizer/03-ar-spec.md, "A. Live AR").
 *
 * Support is decided by `navigator.xr.isSessionSupported('immersive-ar')`, never by the user agent. Only `hit-test`
 * is required; every other feature is optional and used when the browser grants it.
 */

/** `NEXT_PUBLIC_ENABLE_LIVE_AR=false` turns live AR off (photo mode and the 3D room are not affected). */
export const liveArEnabled = () => process.env.NEXT_PUBLIC_ENABLE_LIVE_AR !== 'false';

export type ArSupport = 'ready' | 'disabled' | 'offline' | 'insecure' | 'unsupported';

interface Env {
  navigator: Pick<Navigator, 'onLine'> & { xr?: Pick<XRSystem, 'isSessionSupported'> };
  isSecureContext: boolean;
}

/** The capability checks, in the order the page explains them. */
export async function checkLiveAr(
  env: Env = { navigator, isSecureContext: window.isSecureContext },
): Promise<ArSupport> {
  if (!liveArEnabled()) return 'disabled';
  if (!env.navigator.onLine) return 'offline';
  if (!env.isSecureContext) return 'insecure';
  const xr = env.navigator.xr;
  if (!xr?.isSessionSupported) return 'unsupported';
  try {
    return (await xr.isSessionSupported('immersive-ar')) ? 'ready' : 'unsupported';
  } catch {
    return 'unsupported';
  }
}

export const OPTIONAL_FEATURES = [
  'local-floor',
  'dom-overlay',
  'light-estimation',
  'depth-sensing',
  'camera-access',
  'anchors',
] as const;

/** Session options: everything optional asked for; depth on the CPU (the format phones offer). */
export function sessionInit(overlay: Element, full = true): XRSessionInit {
  if (!full)
    return {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['local-floor', 'dom-overlay'],
      domOverlay: { root: overlay },
    };
  return {
    requiredFeatures: ['hit-test'],
    optionalFeatures: [...OPTIONAL_FEATURES],
    domOverlay: { root: overlay },
    depthSensing: {
      usagePreference: ['cpu-optimized'],
      dataFormatPreference: ['luminance-alpha', 'float32'],
    },
  };
}

export type ArStartError = 'denied' | 'failed';

/** Why a session did not start: the customer said no (camera or AR permission), or anything else. */
export const startErrorOf = (e: unknown): ArStartError => {
  const name = (e as { name?: string } | null)?.name;
  return name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'failed';
};

/**
 * Starts an `immersive-ar` session. When the full request fails for any reason other than a refusal (a browser
 * that rejects an optional feature's options, for example), it is tried once more with the required feature only.
 * Call from a tap: browsers only start AR sessions in response to one.
 */
export async function requestArSession(
  xr: Pick<XRSystem, 'requestSession'>,
  overlay: Element,
): Promise<XRSession> {
  try {
    return await xr.requestSession('immersive-ar', sessionInit(overlay));
  } catch (e) {
    if (startErrorOf(e) === 'denied') throw e;
    return xr.requestSession('immersive-ar', sessionInit(overlay, false));
  }
}

export interface ArFeatures {
  domOverlay: boolean;
  lightEstimation: boolean;
  depth: boolean;
  cameraAccess: boolean;
  anchors: boolean;
  localFloor: boolean;
}

/** What the browser granted. Browsers without `enabledFeatures` are treated as having granted nothing optional. */
export function grantedFeatures(
  session: Pick<XRSession, 'enabledFeatures'> & { depthUsage?: string },
): ArFeatures {
  const on = new Set<string>(session.enabledFeatures ?? []);
  return {
    domOverlay: on.has('dom-overlay'),
    lightEstimation: on.has('light-estimation'),
    depth: on.has('depth-sensing') && session.depthUsage === 'cpu-optimized',
    cameraAccess: on.has('camera-access'),
    anchors: on.has('anchors'),
    localFloor: on.has('local-floor'),
  };
}
