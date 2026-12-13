import type { Page } from '@playwright/test';

/**
 * A small stand-in for an ARCore phone's WebXR, so the live AR flow can run in desktop Chrome: `navigator.xr`, an
 * `immersive-ar` session with hit-test results the test moves around, `XRWebGLLayer` drawing into the page canvas,
 * and (with camera access) a camera image. It checks our session handling and UI, not real tracking: real devices
 * are tested by hand (documentation/visualizer/07-delivery.md, device matrix).
 */
export interface FakeXrOptions {
  /** `isSessionSupported('immersive-ar')` answers this. */
  supported?: boolean;
  /** The session request is refused (permission denied). */
  deny?: boolean;
  /** Optional features the "device" grants (hit-test is always granted). */
  grants?: string[];
}

export interface FakeXrState {
  hit: [number, number, number] | null;
  lastInit: XRSessionInit | null;
  select: () => void;
  ended: boolean;
}

export async function installFakeXr(page: Page, options: FakeXrOptions = {}) {
  await page.addInitScript((o: FakeXrOptions) => {
    const supported = o.supported ?? true;
    const grants = o.grants ?? ['local-floor', 'dom-overlay'];
    type V = [number, number, number];
    const norm = (v: V): V => {
      const l = Math.hypot(...v);
      return [v[0] / l, v[1] / l, v[2] / l];
    };
    const cross = (a: V, b: V): V => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
    // The phone: 1.4 m above the floor, looking down at a point 1.5 m ahead.
    const eye: V = [0, 1.4, 0.3];
    const z = norm([eye[0] - 0, eye[1] - 0, eye[2] + 1.5]);
    const x = norm(cross([0, 1, 0], z));
    const y = cross(z, x);
    const camera = new Float32Array([...x, 0, ...y, 0, ...z, 0, ...eye, 1]);
    const projection = () => {
      const f = 1 / Math.tan((60 * Math.PI) / 360);
      const a = window.innerWidth / window.innerHeight;
      const n = 0.1;
      const far = 100;
      return new Float32Array([
        f / a,
        0,
        0,
        0,
        0,
        f,
        0,
        0,
        0,
        0,
        (far + n) / (n - far),
        -1,
        0,
        0,
        (2 * far * n) / (n - far),
        0,
      ]);
    };
    const rigid = (m: Float32Array) => ({
      matrix: m,
      position: { x: m[12], y: m[13], z: m[14], w: 1 },
      orientation: { x: 0, y: 0, z: 0, w: 1 },
    });

    const state = {
      hit: [0, 0, -1] as V | null,
      lastInit: null as unknown,
      ended: false,
      session: null as EventTarget | null,
      select() {
        state.session?.dispatchEvent(new Event('select'));
      },
    };
    (window as unknown as { __fakeXR: typeof state }).__fakeXR = state;

    class Space {
      getOffsetReferenceSpace() {
        return this;
      }
      addEventListener() {}
      removeEventListener() {}
    }

    class Frame {
      constructor(readonly session: Session) {}
      getViewerPose() {
        const cameraInfo = this.session.enabledFeatures.includes('camera-access')
          ? { width: 640, height: 480 }
          : undefined;
        return {
          transform: rigid(camera),
          emulatedPosition: false,
          views: [
            { eye: 'none', projectionMatrix: projection(), transform: rigid(camera), camera: cameraInfo },
          ],
        };
      }
      getHitTestResults() {
        const h = state.hit;
        if (!h) return [];
        const m = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, h[0], h[1], h[2], 1]);
        return [{ getPose: () => ({ transform: rigid(m) }) }];
      }
      getPose() {
        return null;
      }
    }

    class Session extends EventTarget {
      enabledFeatures: string[];
      renderState: Record<string, unknown> = { baseLayer: null, depthNear: 0.1, depthFar: 1000 };
      inputSources: unknown[] = [];
      environmentBlendMode = 'alpha-blend';
      visibilityState = 'visible';
      constructor(init: XRSessionInit) {
        super();
        const asked = new Set([...(init.requiredFeatures ?? []), ...(init.optionalFeatures ?? [])]);
        this.enabledFeatures = ['hit-test', ...grants.filter((g) => asked.has(g))];
      }
      updateRenderState(s: Record<string, unknown>) {
        Object.assign(this.renderState, s);
      }
      async requestReferenceSpace(type: string) {
        if (type === 'local-floor' && !this.enabledFeatures.includes('local-floor'))
          throw new DOMException('not granted', 'NotSupportedError');
        return new Space();
      }
      async requestHitTestSource() {
        return { cancel() {} };
      }
      requestAnimationFrame(cb: (t: number, f: Frame) => void) {
        return window.requestAnimationFrame((t) => {
          if (!state.ended) cb(t, new Frame(this));
        });
      }
      cancelAnimationFrame(id: number) {
        window.cancelAnimationFrame(id);
      }
      async end() {
        if (state.ended) return;
        state.ended = true;
        this.dispatchEvent(new Event('end'));
      }
    }

    (window as unknown as Record<string, unknown>).XRWebGLLayer = class {
      framebuffer = null;
      framebufferWidth = window.innerWidth;
      framebufferHeight = window.innerHeight;
      ignoreDepthValues = true;
      getViewport() {
        return { x: 0, y: 0, width: this.framebufferWidth, height: this.framebufferHeight };
      }
    };
    // Camera access: a striped "camera image" texture. No projection layers, so three uses XRWebGLLayer.
    let cameraTexture: WebGLTexture | null = null;
    (window as unknown as Record<string, unknown>).XRWebGLBinding = class {
      constructor(
        _s: unknown,
        readonly gl: WebGL2RenderingContext,
      ) {}
      getDepthInformation() {
        return null;
      }
      getCameraImage(cam: { width: number; height: number }) {
        const gl = this.gl;
        if (cameraTexture) return cameraTexture;
        const px = new Uint8Array(cam.width * cam.height * 4);
        for (let i = 0; i < cam.width * cam.height; i++) {
          const band = Math.floor((i % cam.width) / 40) % 2 ? 150 : 110;
          px.set([band, band - 10, band - 25, 255], i * 4);
        }
        const prev = gl.getParameter(gl.TEXTURE_BINDING_2D);
        cameraTexture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, cameraTexture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cam.width, cam.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindTexture(gl.TEXTURE_2D, prev);
        return cameraTexture;
      }
    };

    const xr = {
      isSessionSupported: async (mode: string) => supported && mode === 'immersive-ar',
      requestSession: async (mode: string, init: XRSessionInit) => {
        state.lastInit = init;
        if (o.deny) throw new DOMException('refused', 'NotAllowedError');
        if (mode !== 'immersive-ar') throw new DOMException('mode', 'NotSupportedError');
        state.ended = false;
        const s = new Session(init);
        state.session = s;
        return s;
      },
      addEventListener() {},
      removeEventListener() {},
    };
    Object.defineProperty(Navigator.prototype, 'xr', { get: () => xr, configurable: true });
    // Desktop Chrome has no XR device, so its own makeXRCompatible() refuses.
    for (const C of [WebGLRenderingContext, WebGL2RenderingContext])
      (C.prototype as unknown as { makeXRCompatible: () => Promise<void> }).makeXRCompatible = () =>
        Promise.resolve();
  }, options);
}

/** Moves the fake floor hit (metres), or removes it with null. */
export const setHit = (page: Page, hit: [number, number, number] | null) =>
  page.evaluate((h) => {
    (window as unknown as { __fakeXR: FakeXrState }).__fakeXR.hit = h;
  }, hit);
