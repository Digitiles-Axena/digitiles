/**
 * Live AR on the floor with WebXR (documentation/visualizer/03-ar-spec.md, "A. Live AR"). Plain three.js on the
 * WebXR Device API: no AR library. Loaded only on the live AR page.
 *
 * - Scanning: a reticle follows hit-test results on horizontal surfaces.
 * - Marking: taps (the session's `select`, or the "Add point" button) put marks on the floor; a mark near the first
 *   closes the outline. "2 m × 2 m patch" is the shortcut.
 * - Tiling: the outline becomes a flat mesh with the shared tile material at true millimetre scale.
 * - Staying put: with `anchors`, the floor follows the anchor as tracking improves; the floor height is also
 *   corrected when hit-tests inside the outline disagree by more than 2 cm per metre.
 * - Optional, when granted: light estimation (three's XREstimatedLight), depth occlusion (CPU depth into the tile
 *   material) and camera access (the snapshot).
 */
import * as THREE from 'three';
import { XREstimatedLight } from 'three/examples/jsm/webxr/XREstimatedLight.js';
import {
  NO_FLOOR_MS,
  addMark,
  closeMarks,
  floorCorrection,
  frameFor,
  isHorizontal,
  outlineAreaM2,
  patchAround,
  snapshotSetup,
  toFloor,
  type ArSnapshotSetup,
  type MarkStatus,
  type V3,
} from '@/domain/ar';
import { pointInPolygon } from '@/domain/polygon';
import type { ArFeatures } from '@/lib/live-ar';
import { applyDepthOcclusion, applyTileLook, createTileMaterial } from '../engine/tile-material';
import { acquireFaces, placeholderFaces, type FaceTexture } from '../engine/face-texture';
import type { SurfaceLook } from '../room/room-canvas';

export type ArPhase = 'scanning' | 'no-floor' | 'marking' | 'tiled';

export interface ArStatus {
  phase: ArPhase;
  /** A floor point is under the reticle now. */
  onFloor: boolean;
  marks: number;
  /** Marked area once the outline is closed. */
  areaM2: number | null;
  /** Why the last mark was refused, for a hint (cleared by the next accepted one). */
  refused: MarkStatus | null;
  /** The texture is loading (tiles show a placeholder meanwhile). */
  loading: boolean;
}

export interface ArSnapshot {
  /** The camera image (the room photo of the design), at most 2048 px on its long side. */
  photo: HTMLCanvasElement;
  /** The camera image with the tiles, same size. */
  picture: HTMLCanvasElement;
  /** Photo mode marks, or null when no floor square fits in the picture (the picture can still be downloaded). */
  marks: ArSnapshotSetup | null;
}

export interface ArEngineOptions {
  session: XRSession;
  features: ArFeatures;
  /** Element for the renderer's canvas (behind the overlay; only seen where the page itself is visible). */
  stage: HTMLElement;
  onStatus: (s: ArStatus) => void;
  onEnd: () => void;
}

const SNAPSHOT_MAX_SIDE = 2048;
const WHITE = 0xffffff;

/** Linear → sRGB, one channel 0..1. */
const toSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);

type XRViewWithCamera = XRView & { camera?: { width: number; height: number } };

export class LiveArEngine {
  private readonly session: XRSession;
  private readonly features: ArFeatures;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera();
  private readonly onStatus: ArEngineOptions['onStatus'];
  private readonly onEnd: ArEngineOptions['onEnd'];

  /** Everything placed on the floor; its matrix follows the anchor and the height correction. */
  private readonly floorRoot = new THREE.Group();
  private readonly tileGroup = new THREE.Group();
  private readonly marksGroup = new THREE.Group();
  private readonly reticle: THREE.Mesh;
  private readonly lines: THREE.Line;
  private readonly preview: THREE.Line;
  private readonly material = createTileMaterial();
  private tileMesh: THREE.Mesh | null = null;
  private readonly defaultLights = new THREE.Group();
  private estimated: XREstimatedLight | null = null;

  private hitSource: XRHitTestSource | null = null;
  private hit: { result: XRHitTestResult; world: V3 } | null = null;
  private everHit = false;
  private startedAt = -1;
  private now = 0;
  private heading: V3 = [0, 0, -1];
  private viewerPos: V3 = [0, 0, 0];

  /** Marks in floor-root space. */
  private points: V3[] = [];
  private closed = false;
  private refused: MarkStatus | null = null;

  private anchor: XRAnchor | null = null;
  private anchorOffset: THREE.Matrix4 | null = null;
  private anchorPending = false;
  private readonly anchorMatrix = new THREE.Matrix4();
  private heightFix = 0;

  private look: SurfaceLook | null = null;
  private faces: FaceTexture | null = null;
  private placeholder: FaceTexture | null = null;
  private releaseFaces: (() => void) | null = null;
  private loading = false;

  private depthData: Float32Array | null = null;
  private depthTexture: THREE.DataTexture | null = null;
  private readonly depthUv = new THREE.Matrix4();

  private snapshotRequest: { resolve: (s: ArSnapshot) => void; reject: (e: Error) => void } | null = null;
  private lastStatus = '';
  private ended = false;

  private constructor(o: ArEngineOptions, renderer: THREE.WebGLRenderer) {
    this.session = o.session;
    this.features = o.features;
    this.renderer = renderer;
    this.onStatus = o.onStatus;
    this.onEnd = o.onEnd;

    const hemi = new THREE.HemisphereLight(WHITE, 0xb8b2a8, Math.PI * 0.85);
    const sun = new THREE.DirectionalLight(WHITE, 0.6);
    sun.position.set(0.5, 3, 1);
    this.defaultLights.add(hemi, sun);
    this.scene.add(this.defaultLights);

    this.material.side = THREE.DoubleSide;
    this.floorRoot.matrixAutoUpdate = false;
    this.floorRoot.add(this.tileGroup, this.marksGroup);
    this.scene.add(this.floorRoot);

    const ring = new THREE.RingGeometry(0.07, 0.09, 40).rotateX(-Math.PI / 2);
    this.reticle = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: WHITE, depthTest: false }));
    this.reticle.matrixAutoUpdate = false;
    this.reticle.visible = false;
    this.reticle.renderOrder = 10;
    this.scene.add(this.reticle);

    const lineMat = new THREE.LineBasicMaterial({
      color: WHITE,
      depthTest: false,
      transparent: true,
      opacity: 0.9,
    });
    this.lines = new THREE.Line(new THREE.BufferGeometry(), lineMat);
    this.lines.renderOrder = 11;
    this.lines.frustumCulled = false;
    this.marksGroup.add(this.lines);
    this.preview = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineDashedMaterial({ color: WHITE, depthTest: false, dashSize: 0.05, gapSize: 0.04 }),
    );
    this.preview.renderOrder = 11;
    this.preview.frustumCulled = false;
    this.scene.add(this.preview);
  }

  /** Sets up rendering for a started session. */
  static async create(o: ArEngineOptions): Promise<LiveArEngine> {
    const canvas = document.createElement('canvas');
    canvas.className = 'block size-full';
    o.stage.appendChild(canvas);
    const context = canvas.getContext('webgl2', { xrCompatible: true, alpha: true, antialias: true });
    if (!context) throw new Error('webgl2');
    const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true });
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType(o.features.localFloor ? 'local-floor' : 'local');
    const engine = new LiveArEngine(o, renderer);
    if (o.features.lightEstimation) engine.useEstimatedLight();
    o.session.addEventListener('end', engine.handleEnd);
    o.session.addEventListener('select', engine.handleSelect);
    await renderer.xr.setSession(o.session);
    const viewer = await o.session.requestReferenceSpace('viewer');
    engine.hitSource = (await o.session.requestHitTestSource?.({ space: viewer })) ?? null;
    if (!engine.hitSource) throw new Error('hit-test');
    renderer.setAnimationLoop(engine.frame);
    return engine;
  }

  private useEstimatedLight() {
    const light = new XREstimatedLight(this.renderer);
    this.estimated = light;
    light.addEventListener('estimationstart', () => {
      this.scene.remove(this.defaultLights);
      this.scene.add(light);
      if (light.environment) this.scene.environment = light.environment;
    });
    light.addEventListener('estimationend', () => {
      this.scene.remove(light);
      this.scene.add(this.defaultLights);
      this.scene.environment = null;
    });
  }

  /* ---------- Marks ---------- */

  private worldToRoot(p: V3): V3 {
    const v = new THREE.Vector3(...p).applyMatrix4(this.floorRoot.matrix.clone().invert());
    return [v.x, v.y, v.z];
  }

  private rootToWorld(p: V3): V3 {
    const v = new THREE.Vector3(...p).applyMatrix4(this.floorRoot.matrix);
    return [v.x, v.y, v.z];
  }

  /** Marks the floor point under the reticle. Null when there is no floor under it. */
  mark(): MarkStatus | null {
    if (!this.hit || this.closed) return null;
    const first = this.points.length === 0;
    const r = addMark(this.points, this.worldToRoot(this.hit.world));
    this.refused = r.status === 'added' || r.status === 'closed' ? null : r.status;
    this.points = r.points;
    if (first && r.status === 'added') this.placeAnchor();
    if (r.closed) this.close();
    this.drawMarks();
    this.emit();
    return r.status;
  }

  /** Closes the outline by hand (the "Done" button), when it is a proper area. */
  finish(): MarkStatus {
    const r = closeMarks(this.points);
    this.refused = r.closed ? null : r.status;
    if (r.closed) this.close();
    this.drawMarks();
    this.emit();
    return r.status;
  }

  /** The 2 m × 2 m shortcut around the reticle (or the first mark). */
  patch(): boolean {
    const centre = this.points[0] ?? (this.hit ? this.worldToRoot(this.hit.world) : null);
    if (!centre) return false;
    const hadAnchor = this.points.length > 0;
    this.points = patchAround(centre, this.heading);
    this.refused = null;
    if (!hadAnchor) this.placeAnchor();
    this.close();
    this.drawMarks();
    this.emit();
    return true;
  }

  undo() {
    if (this.closed) this.open();
    else this.points = this.points.slice(0, -1);
    if (this.points.length === 0) this.dropAnchor();
    this.refused = null;
    this.drawMarks();
    this.emit();
  }

  clear() {
    this.open();
    this.points = [];
    this.refused = null;
    this.dropAnchor();
    this.drawMarks();
    this.emit();
  }

  private placeAnchor() {
    if (!this.features.anchors || !this.hit?.result.createAnchor) return;
    this.anchorPending = true;
    this.hit.result
      .createAnchor()
      .then((a) => {
        if (this.ended || !this.anchorPending) return a.delete();
        this.anchor = a;
        this.anchorOffset = null;
      })
      .catch(() => undefined)
      .finally(() => {
        this.anchorPending = false;
      });
  }

  private dropAnchor() {
    this.anchorPending = false;
    this.anchor?.delete();
    this.anchor = null;
    this.anchorOffset = null;
    this.heightFix = 0;
    this.floorRoot.matrix.identity();
    this.floorRoot.matrixWorldNeedsUpdate = true;
  }

  private close() {
    this.closed = true;
    this.buildTiles();
  }

  private open() {
    this.closed = false;
    if (this.tileMesh) {
      this.tileGroup.remove(this.tileMesh);
      this.tileMesh.geometry.dispose();
      this.tileMesh = null;
    }
  }

  private drawMarks() {
    for (const c of [...this.marksGroup.children]) if (c !== this.lines) this.marksGroup.remove(c);
    const dotGeo = new THREE.CircleGeometry(0.022, 20).rotateX(-Math.PI / 2);
    const dotMat = new THREE.MeshBasicMaterial({ color: WHITE, depthTest: false });
    for (const p of this.points) {
      const d = new THREE.Mesh(dotGeo, dotMat);
      d.position.set(p[0], p[1] + 0.002, p[2]);
      d.renderOrder = 12;
      this.marksGroup.add(d);
    }
    const pts = this.points.map((p) => new THREE.Vector3(p[0], p[1] + 0.002, p[2]));
    if (this.closed && pts.length) pts.push(pts[0]!.clone());
    this.lines.geometry.dispose();
    this.lines.geometry = new THREE.BufferGeometry().setFromPoints(pts);
  }

  /* ---------- Tiles ---------- */

  /** The marks' floor frame and outline (mm), in floor-root space. */
  private outline() {
    const frame = frameFor(this.points, this.heading);
    return frame ? { frame, outline: this.points.map((p) => toFloor(frame, p)) } : null;
  }

  private buildTiles() {
    const o = this.outline();
    if (!o) return;
    const shape = new THREE.Shape(o.outline.map(([u, v]) => new THREE.Vector2(u, v)));
    const geo = new THREE.ShapeGeometry(shape);
    if (this.tileMesh) {
      this.tileMesh.geometry.dispose();
      this.tileMesh.geometry = geo;
    } else {
      this.tileMesh = new THREE.Mesh(geo, this.material);
      this.tileMesh.scale.setScalar(0.001);
      this.tileMesh.rotation.x = -Math.PI / 2;
      this.tileGroup.add(this.tileMesh);
    }
    this.tileGroup.position.set(...o.frame.origin);
    this.tileGroup.rotation.set(0, Math.atan2(-o.frame.e1[2], o.frame.e1[0]), 0);
    this.tileMesh.visible = !!this.look;
  }

  /** The tiles to show (null hides them, keeping the outline). */
  setLook(look: SurfaceLook | null) {
    const key = look?.source.key ?? null;
    if (key !== (this.look?.source.key ?? null)) {
      this.releaseFaces?.();
      this.releaseFaces = null;
      this.faces = null;
      if (look) {
        this.loading = true;
        const a = acquireFaces(look.source);
        this.releaseFaces = a.release;
        a.promise.then(
          (f) => {
            if (this.look?.source.key !== key) return;
            this.faces = f;
            this.loading = false;
            this.applyLook();
            this.emit();
          },
          () => {
            if (this.look?.source.key !== key) return;
            this.loading = false;
            this.emit();
          },
        );
      }
    }
    this.look = look;
    this.applyLook();
    this.emit();
  }

  private applyLook() {
    if (this.tileMesh) this.tileMesh.visible = !!this.look;
    if (!this.look) return;
    this.placeholder ??= placeholderFaces();
    const f = this.faces ?? this.placeholder;
    applyTileLook(this.material, {
      layout: this.look.layout,
      faces: f.texture,
      imageLongIsX: f.imageLongIsX,
      roughness: this.look.roughness,
      groutColour: this.look.groutColour,
      paint: '#FFFFFF',
      tiledHeightMm: null,
    });
  }

  /* ---------- Frame loop ---------- */

  private readonly frame = (time: number, frame?: XRFrame) => {
    if (!frame || this.ended) return;
    if (this.startedAt < 0) this.startedAt = time;
    this.now = time;
    const ref = this.renderer.xr.getReferenceSpace();
    const pose = ref ? frame.getViewerPose(ref) : null;
    if (!ref || !pose) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const m = pose.transform.matrix;
    this.viewerPos = [m[12]!, m[13]!, m[14]!];
    this.heading = [-m[8]!, -m[9]!, -m[10]!];

    this.followAnchor(frame, ref);
    this.hitTest(frame, ref);
    this.drawPreview();
    const view = pose.views[0] as XRViewWithCamera | undefined;
    if (view && this.features.depth) this.updateDepth(frame, view);

    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    (this.material.userData.uniforms.uViewport.value as THREE.Vector2).copy(size);
    this.renderer.render(this.scene, this.camera);

    if (this.snapshotRequest && view) {
      const req = this.snapshotRequest;
      this.snapshotRequest = null;
      try {
        req.resolve(this.capture(view, size));
      } catch (e) {
        req.reject(e instanceof Error ? e : new Error('snapshot'));
      }
    }
    this.emit();
  };

  private followAnchor(frame: XRFrame, ref: XRReferenceSpace) {
    let base = new THREE.Matrix4();
    if (this.anchor && frame.trackedAnchors?.has(this.anchor)) {
      const p = frame.getPose(this.anchor.anchorSpace, ref);
      if (p) {
        this.anchorMatrix.fromArray(p.transform.matrix);
        // Keep the floor where it is now; from here on it moves with the anchor.
        this.anchorOffset ??= this.anchorMatrix
          .clone()
          .invert()
          .multiply(
            new THREE.Matrix4().makeTranslation(0, -this.heightFix, 0).multiply(this.floorRoot.matrix),
          );
        base = this.anchorMatrix.clone().multiply(this.anchorOffset);
      }
    } else if (!this.anchor) {
      base = new THREE.Matrix4();
    } else {
      return; // anchor not tracked this frame: leave the floor where it was
    }
    this.floorRoot.matrix.makeTranslation(0, this.heightFix, 0).multiply(base);
    this.floorRoot.matrixWorldNeedsUpdate = true;
  }

  private hitTest(frame: XRFrame, ref: XRReferenceSpace) {
    this.hit = null;
    if (this.hitSource) {
      for (const result of frame.getHitTestResults(this.hitSource)) {
        const p = result.getPose(ref);
        if (!p || !isHorizontal(p.transform.matrix)) continue;
        const t = p.transform.matrix;
        this.hit = { result, world: [t[12]!, t[13]!, t[14]!] };
        this.reticle.matrix.fromArray(t);
        break;
      }
    }
    this.reticle.visible = !!this.hit && !this.closed;
    if (this.hit) this.everHit = true;
    if (this.hit && this.closed && this.points.length) this.correctHeight(this.hit.world);
  }

  /** Re-anchors the floor height to a hit-test inside the outline when the two drift apart. */
  private correctHeight(world: V3) {
    const local = this.worldToRoot(world);
    const o = this.outline();
    if (!o || !pointInPolygon(toFloor(o.frame, local), o.outline)) return;
    const dist = Math.hypot(world[0] - this.viewerPos[0], world[2] - this.viewerPos[2]);
    const dy = floorCorrection(this.points[0]![1], local[1], dist);
    if (dy === null) return;
    this.heightFix += dy;
    this.floorRoot.matrix.premultiply(new THREE.Matrix4().makeTranslation(0, dy, 0));
    this.floorRoot.matrixWorldNeedsUpdate = true;
  }

  private drawPreview() {
    const last = this.points[this.points.length - 1];
    const show = !!last && !!this.hit && !this.closed;
    this.preview.visible = show;
    if (!show) return;
    const a = this.rootToWorld(last);
    this.preview.geometry.dispose();
    this.preview.geometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(a[0], a[1] + 0.002, a[2]),
      new THREE.Vector3(this.hit!.world[0], this.hit!.world[1] + 0.002, this.hit!.world[2]),
    ]);
    this.preview.computeLineDistances();
  }

  private updateDepth(frame: XRFrame, view: XRView) {
    let info: XRCPUDepthInformation | null | undefined;
    try {
      info = frame.getDepthInformation(view);
    } catch {
      return;
    }
    if (!info) return;
    const n = info.width * info.height;
    if (
      !this.depthTexture ||
      this.depthTexture.image.width !== info.width ||
      this.depthTexture.image.height !== info.height
    ) {
      this.depthTexture?.dispose();
      this.depthData = new Float32Array(n);
      this.depthTexture = new THREE.DataTexture(
        this.depthData,
        info.width,
        info.height,
        THREE.RedFormat,
        THREE.FloatType,
      );
      this.depthTexture.minFilter = THREE.NearestFilter;
      this.depthTexture.magFilter = THREE.NearestFilter;
    }
    const k = info.rawValueToMeters;
    const src =
      this.session.depthDataFormat === 'float32' ? new Float32Array(info.data) : new Uint16Array(info.data);
    const out = this.depthData!;
    for (let i = 0; i < n; i++) out[i] = src[i]! * k;
    this.depthTexture.needsUpdate = true;
    this.depthUv.fromArray(info.normDepthBufferFromNormView.matrix);
    applyDepthOcclusion(this.material, { map: this.depthTexture, uvTransform: this.depthUv });
  }

  /* ---------- Status ---------- */

  private emit() {
    const phase: ArPhase = this.closed
      ? 'tiled'
      : this.points.length
        ? 'marking'
        : !this.everHit && this.startedAt >= 0 && this.now - this.startedAt >= NO_FLOOR_MS
          ? 'no-floor'
          : 'scanning';
    const s: ArStatus = {
      phase,
      onFloor: !!this.hit,
      marks: this.points.length,
      areaM2: this.closed ? Math.round(outlineAreaM2(this.points) * 100) / 100 : null,
      refused: this.refused,
      loading: this.loading,
    };
    const key = JSON.stringify(s);
    if (key === this.lastStatus) return;
    this.lastStatus = key;
    this.onStatus(s);
  }

  /** Scans again after "No floor found" (the 20 s count restarts). */
  rescan() {
    this.startedAt = -1;
    this.emit();
  }

  /* ---------- Snapshot ---------- */

  /** The camera image and the picture with tiles (needs `camera-access`), taken on the next frame. */
  snapshot(): Promise<ArSnapshot> {
    if (!this.features.cameraAccess) return Promise.reject(new Error('camera-access'));
    if (this.snapshotRequest) return Promise.reject(new Error('busy'));
    return new Promise((resolve, reject) => {
      this.snapshotRequest = { resolve, reject };
    });
  }

  private capture(view: XRViewWithCamera, viewport: THREE.Vector2): ArSnapshot {
    const cam = view.camera;
    const tex = cam
      ? (this.renderer.xr.getCameraTexture(
          cam as unknown as Parameters<THREE.WebXRManager['getCameraTexture']>[0],
        ) ?? null)
      : null;
    if (!cam || !tex) throw new Error('camera-image');
    const k = Math.min(1, SNAPSHOT_MAX_SIDE / Math.max(cam.width, cam.height));
    const W = Math.max(1, Math.round(cam.width * k));
    const H = Math.max(1, Math.round(cam.height * k));
    const r = this.renderer;
    const prevTarget = r.getRenderTarget();
    const uniforms = this.material.userData.uniforms;
    const hidden = [this.reticle, this.marksGroup, this.preview].filter((o) => o.visible);
    const floatOk = r.extensions.has('EXT_color_buffer_float');
    const camTarget = new THREE.WebGLRenderTarget(W, H);
    const tileTarget = new THREE.WebGLRenderTarget(W, H, {
      type: floatOk ? THREE.FloatType : THREE.UnsignedByteType,
    });
    const quad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: { map: { value: tex } },
        vertexShader:
          'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader:
          'uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = texture2D(map, vUv); }',
        depthTest: false,
        depthWrite: false,
      }),
    );
    const quadScene = new THREE.Scene().add(quad);
    const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const snapCam = new THREE.PerspectiveCamera();
    snapCam.matrixAutoUpdate = false;
    snapCam.matrixWorldAutoUpdate = false;
    snapCam.matrixWorld.fromArray(view.transform.matrix);
    snapCam.matrixWorldInverse.copy(snapCam.matrixWorld).invert();
    snapCam.projectionMatrix.fromArray(view.projectionMatrix);
    snapCam.projectionMatrixInverse.copy(snapCam.projectionMatrix).invert();

    const camPx = new Uint8Array(W * H * 4);
    const tilePx = floatOk ? new Float32Array(W * H * 4) : new Uint8Array(W * H * 4);
    r.xr.enabled = false;
    try {
      hidden.forEach((o) => (o.visible = false));
      r.setRenderTarget(camTarget);
      r.clear();
      r.render(quadScene, flat);
      r.readRenderTargetPixels(camTarget, 0, 0, W, H, camPx);
      (uniforms.uViewport.value as THREE.Vector2).set(W, H);
      r.setRenderTarget(tileTarget);
      r.clear();
      r.render(this.scene, snapCam);
      r.readRenderTargetPixels(tileTarget, 0, 0, W, H, tilePx);
    } finally {
      hidden.forEach((o) => (o.visible = true));
      (uniforms.uViewport.value as THREE.Vector2).copy(viewport);
      r.xr.enabled = true;
      r.setRenderTarget(prevTarget);
      camTarget.dispose();
      tileTarget.dispose();
      quad.geometry.dispose();
      (quad.material as THREE.Material).dispose();
    }

    // Read-back rows start at the bottom; tiles come out linear (premultiplied where blended).
    const photo = document.createElement('canvas');
    const picture = document.createElement('canvas');
    photo.width = picture.width = W;
    photo.height = picture.height = H;
    const pData = new ImageData(W, H);
    const cData = new ImageData(W, H);
    const scale = floatOk ? 1 : 1 / 255;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const src = ((H - 1 - y) * W + x) * 4;
        const dst = (y * W + x) * 4;
        const a = Math.min(1, Math.max(0, tilePx[src + 3]! * scale));
        for (let c = 0; c < 3; c++) {
          const camV = camPx[src + c]!;
          pData.data[dst + c] = camV;
          const lin = a > 0 ? Math.min(1, Math.max(0, (tilePx[src + c]! * scale) / a)) : 0;
          cData.data[dst + c] = Math.round(camV * (1 - a) + toSrgb(lin) * 255 * a);
        }
        pData.data[dst + 3] = 255;
        cData.data[dst + 3] = 255;
      }
    }
    photo.getContext('2d')!.putImageData(pData, 0, 0);
    picture.getContext('2d')!.putImageData(cData, 0, 0);

    // Photo mode marks, from the marks in world space.
    const world = this.points.map((p) => this.rootToWorld(p));
    const frame = this.closed ? frameFor(world, this.heading) : null;
    const marks = frame
      ? snapshotSetup(
          { width: W, height: H, projection: view.projectionMatrix, transform: view.transform.matrix },
          frame,
          world.map((p) => toFloor(frame, p)),
        )
      : null;
    return { photo, picture, marks };
  }

  /* ---------- End ---------- */

  private readonly handleSelect = () => {
    this.mark();
  };

  private readonly handleEnd = () => {
    this.dispose();
    this.onEnd();
  };

  /** Ends the session (the page also calls this when it unmounts). */
  async end() {
    if (this.ended) return;
    try {
      await this.session.end();
    } catch {
      this.handleEnd();
    }
  }

  private dispose() {
    if (this.ended) return;
    this.ended = true;
    this.snapshotRequest?.reject(new Error('ended'));
    this.snapshotRequest = null;
    this.session.removeEventListener('end', this.handleEnd);
    this.session.removeEventListener('select', this.handleSelect);
    this.hitSource?.cancel();
    this.anchor?.delete();
    this.renderer.setAnimationLoop(null);
    this.releaseFaces?.();
    this.placeholder?.texture.dispose();
    this.estimated?.dispose();
    this.depthTexture?.dispose();
    this.tileMesh?.geometry.dispose();
    this.material.dispose();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Line) o.geometry.dispose();
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
