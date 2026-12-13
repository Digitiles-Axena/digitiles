'use client';
/**
 * Photo mode renderer: the tiled surfaces drawn over the customer's photo from the solved camera, with the shared
 * tile material and the photo's own light carried over. The canvas is transparent; the photo is an <img> behind
 * it. Loaded with next/dynamic (ssr: false) so three.js only reaches the visualizer page.
 */
import * as React from 'react';
import * as THREE from 'three';
import { Canvas, useThree } from '@react-three/fiber';
import type { Pt } from '@/domain/homography';
import { surfacePoint, threeCamera, type Pose } from '@/domain/pose';
import type { SceneSurface } from '@/domain/photo-scene';
import type { ShadeMap } from '@/lib/photo-input';
import type { BinaryMask } from '@/domain/masks';
import { applyPhotoMask, applyPhotoShade, applyTileLook, createTileMaterial } from '../engine/tile-material';
import { acquireFaces, placeholderFaces, type FaceTexture } from '../engine/face-texture';
import type { FacesState, SurfaceLook } from '../room/room-canvas';

export interface PhotoLayer {
  surface: SceneSurface;
  look: SurfaceLook;
  /** Mean linear luminance of the photo inside the outline. */
  shadeRef: number;
}

export interface PhotoCanvasHandle {
  /** Renders the tiles alone at the photo's full size (transparent elsewhere). */
  renderFull: () => HTMLCanvasElement | null;
}

export interface PhotoCanvasProps {
  pose: Pose;
  layers: PhotoLayer[];
  shade: ShadeMap;
  /** 0..1: how much of the photo's light to carry over. */
  strength: number;
  onFaces: (key: string, state: FacesState) => void;
  fallback: React.ReactNode;
  handle: React.Ref<PhotoCanvasHandle>;
}

let placeholder: FaceTexture | null = null;

/** The shade map as a texture: square root of the luminance in 8 bits (finer steps in the shadows), rows from the bottom. */
function shadeTexture(shade: ShadeMap): THREE.DataTexture {
  const { width: w, height: h, data } = shade;
  const px = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = Math.round(Math.sqrt(Math.min(1, Math.max(0, data[y * w + x]!))) * 255);
      const o = ((h - 1 - y) * w + x) * 4;
      px[o] = px[o + 1] = px[o + 2] = v;
      px[o + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

/** A detected-area mask as a texture (rows from the bottom, like gl_FragCoord); smoothed by linear filtering. */
function maskTexture(mask: BinaryMask): THREE.DataTexture {
  const { width: w, height: h, data } = mask;
  const px = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) px[(h - 1 - y) * w + x] = data[y * w + x] ? 255 : 0;
  }
  const t = new THREE.DataTexture(px, w, h, THREE.RedFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

/** Triangulated surface polygon: positions in world metres, uv in surface millimetres. */
function surfaceGeometry(s: SceneSurface): THREE.BufferGeometry {
  const contour = s.uv.map(([u, v]) => new THREE.Vector2(u, v));
  const tris = THREE.ShapeUtils.triangulateShape(contour, []);
  const pos = new Float32Array(s.uv.length * 3);
  const uv = new Float32Array(s.uv.length * 2);
  s.uv.forEach((p: Pt, i) => {
    const w = surfacePoint(s.frame, p);
    pos.set(w, i * 3);
    uv.set(p, i * 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(tris.flat());
  g.computeVertexNormals();
  return g;
}

function useFaces(look: SurfaceLook, onFaces: PhotoCanvasProps['onFaces']): FaceTexture | null {
  const [state, setState] = React.useState<{ key: string; faces: FaceTexture | null } | null>(null);
  const srcRef = React.useRef(look.source);
  srcRef.current = look.source;
  const key = look.source.key;
  React.useEffect(() => {
    const s = srcRef.current;
    let live = true;
    onFaces(s.key, 'loading');
    const a = acquireFaces(s);
    a.promise.then(
      (faces) => {
        if (!live) return;
        setState({ key: s.key, faces });
        onFaces(s.key, 'ready');
      },
      () => {
        if (!live) return;
        setState({ key: s.key, faces: null });
        onFaces(s.key, 'error');
      },
    );
    return () => {
      live = false;
      a.release();
    };
    // The key identifies the source's content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state && state.key === key ? state.faces : null;
}

const viewport = new THREE.Vector2();

function Layer({
  layer,
  shadeMap,
  strength,
  onFaces,
}: {
  layer: PhotoLayer;
  shadeMap: THREE.Texture;
  strength: number;
  onFaces: PhotoCanvasProps['onFaces'];
}) {
  const invalidate = useThree((s) => s.invalidate);
  const mat = React.useMemo(() => {
    const m = createTileMaterial();
    m.side = THREE.DoubleSide;
    return m;
  }, []);
  React.useEffect(() => () => mat.dispose(), [mat]);
  const geometry = React.useMemo(() => surfaceGeometry(layer.surface), [layer.surface]);
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  const faces = useFaces(layer.look, onFaces);
  const maskTex = React.useMemo(
    () => (layer.surface.mask ? maskTexture(layer.surface.mask) : null),
    [layer.surface.mask],
  );
  React.useEffect(() => () => maskTex?.dispose(), [maskTex]);
  React.useLayoutEffect(() => {
    placeholder ??= placeholderFaces();
    const f = faces ?? placeholder;
    applyTileLook(mat, {
      layout: layer.look.layout,
      faces: f.texture,
      imageLongIsX: f.imageLongIsX,
      roughness: layer.look.roughness,
      groutColour: layer.look.groutColour,
      paint: '#FFFFFF',
      // The tiled height is already cut out of the geometry; above it the photo shows through.
      tiledHeightMm: null,
    });
    applyPhotoShade(mat, { map: shadeMap, ref: layer.shadeRef, strength });
    applyPhotoMask(mat, maskTex);
    invalidate();
  }, [layer, faces, mat, shadeMap, strength, maskTex, invalidate]);
  return (
    <mesh
      geometry={geometry}
      material={mat}
      onBeforeRender={(gl) => {
        gl.getDrawingBufferSize(viewport);
        (mat.userData.uniforms.uViewport.value as THREE.Vector2).copy(viewport);
      }}
    />
  );
}

function Rig({ pose, handle }: { pose: Pose; handle: PhotoCanvasProps['handle'] }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  React.useLayoutEffect(() => {
    const c = threeCamera(pose);
    camera.fov = c.fovY;
    camera.aspect = c.aspect;
    camera.near = 0.02;
    camera.far = 500;
    camera.position.set(...c.position);
    const m = new THREE.Matrix4().makeBasis(
      new THREE.Vector3(...c.x),
      new THREE.Vector3(...c.y),
      new THREE.Vector3(...c.z),
    );
    camera.quaternion.setFromRotationMatrix(m);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    invalidate();
  }, [pose, camera, invalidate]);

  React.useImperativeHandle(
    handle,
    () => ({
      renderFull: () => {
        const { width, height } = pose.K;
        const size = gl.getSize(new THREE.Vector2());
        const dpr = gl.getPixelRatio();
        const out = document.createElement('canvas');
        out.width = width;
        out.height = height;
        try {
          gl.setPixelRatio(1);
          gl.setSize(width, height, false);
          camera.aspect = width / height;
          camera.updateProjectionMatrix();
          gl.render(scene, camera);
          // Copy straight after rendering, while the drawing buffer still holds the frame.
          out.getContext('2d')!.drawImage(gl.domElement, 0, 0, width, height);
        } catch {
          return null;
        } finally {
          gl.setPixelRatio(dpr);
          gl.setSize(size.x, size.y, false);
          invalidate();
        }
        return out;
      },
    }),
    [gl, scene, camera, pose, invalidate],
  );
  return null;
}

export default function PhotoCanvas({
  pose,
  layers,
  shade,
  strength,
  onFaces,
  fallback,
  handle,
}: PhotoCanvasProps) {
  const shadeMap = React.useMemo(() => shadeTexture(shade), [shade]);
  React.useEffect(() => () => shadeMap.dispose(), [shadeMap]);
  const [dpr] = React.useState(() =>
    typeof window === 'undefined' ? 1 : Math.min(2, Math.max(1, window.devicePixelRatio || 1)),
  );
  return (
    <Canvas
      dpr={dpr}
      frameloop="demand"
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        // Flat, exact colours: the photo's own light is applied in the tile shader.
        gl.toneMapping = THREE.NoToneMapping;
        gl.setClearColor(0x000000, 0);
      }}
      fallback={fallback}
      style={{ position: 'absolute', inset: 0 }}
    >
      <ambientLight intensity={Math.PI} />
      <Rig pose={pose} handle={handle} />
      {layers.map((l) => (
        <Layer key={l.surface.id} layer={l} shadeMap={shadeMap} strength={strength} onFaces={onFaces} />
      ))}
    </Canvas>
  );
}
