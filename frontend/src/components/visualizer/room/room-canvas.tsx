'use client';
/**
 * The 3D room (and the flat 2D view of one surface), rendered with three.js through React Three Fiber.
 * Loaded with next/dynamic (ssr: false) so three.js only reaches the visualizer page.
 */
import * as React from 'react';
import * as THREE from 'three';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import {
  ContactShadows,
  Environment,
  Lightformer,
  OrbitControls,
  OrthographicCamera,
  PerformanceMonitor,
  PerspectiveCamera,
} from '@react-three/drei';
import {
  SURFACE_IDS,
  WALLS,
  surfaceSize,
  validOpenings,
  wallLength,
  wallOf,
  wallSurface,
  type Lighting,
  type Opening,
  type RoomSpec,
  type SurfaceId,
} from '@/domain/room';
import type { TileLayout } from '@/domain/tiling';
import { createTileMaterial, applyTileLook } from '../engine/tile-material';
import { acquireFaces, placeholderFaces, type FaceSource, type FaceTexture } from '../engine/face-texture';
import {
  MM,
  floorGeometry,
  wallGeometry,
  wallNormal,
  wallPoint,
  wallTransform,
} from '../engine/room-geometry';
import { Fixtures, fixturesFor } from './fixtures';

export type CameraPreset = 'doorway' | 'top' | 'floor';
export type FacesState = 'loading' | 'ready' | 'error';

export interface SurfaceLook {
  source: FaceSource;
  layout: TileLayout;
  roughness: number;
  groutColour: string;
  tiledHeightMm: number | null;
}

export interface RoomCanvasProps {
  room: RoomSpec;
  looks: Record<SurfaceId, SurfaceLook | null>;
  paints: Record<SurfaceId, string>;
  lighting: Lighting;
  view: '2d' | '3d';
  /** Surface shown in the 2D view. */
  focus: SurfaceId;
  preset: CameraPreset;
  /** Changes when the same preset is picked again, to reset the camera. */
  presetNonce: number;
  onSelect: (id: SurfaceId) => void;
  onFaces: (key: string, state: FacesState) => void;
  /** Shown when WebGL is not available. */
  fallback: React.ReactNode;
  /** Renders the current view to an image (for a saved design's picture). */
  handle?: React.Ref<RoomCanvasHandle>;
}

export interface RoomCanvasHandle {
  /** The current view at most `maxSide` pixels on its long side, or null when it cannot be read. */
  capture: (maxSide: number) => HTMLCanvasElement | null;
}

function Capture({ handle }: { handle: React.Ref<RoomCanvasHandle> }) {
  const { gl, scene, camera } = useThree();
  React.useImperativeHandle(
    handle,
    () => ({
      capture: (maxSide) => {
        try {
          gl.render(scene, camera);
          // Copy straight after rendering, while the drawing buffer still holds the frame.
          const src = gl.domElement;
          const k = Math.min(1, maxSide / Math.max(src.width, src.height));
          const out = document.createElement('canvas');
          out.width = Math.max(1, Math.round(src.width * k));
          out.height = Math.max(1, Math.round(src.height * k));
          const ctx = out.getContext('2d')!;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(src, 0, 0, out.width, out.height);
          return out;
        } catch {
          return null;
        }
      },
    }),
    [gl, scene, camera],
  );
  return null;
}

const PLAIN_FLOOR = '#CFC8BD';
const CEILING = '#F7F6F3';
const BACKGROUND = '#E6ECF1';
let placeholder: FaceTexture | null = null;

function useFaces(src: FaceSource | null, onFaces: RoomCanvasProps['onFaces']): FaceTexture | null {
  const [state, setState] = React.useState<{ key: string; faces: FaceTexture | null } | null>(null);
  const srcRef = React.useRef(src);
  srcRef.current = src;
  const key = src?.key ?? null;
  React.useEffect(() => {
    const s = srcRef.current;
    if (!s) return;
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

function Surface({
  id,
  geometry,
  look,
  paint,
  onSelect,
  onFaces,
  ...mesh
}: {
  id: SurfaceId;
  geometry: THREE.BufferGeometry;
  look: SurfaceLook | null;
  paint: string;
  onSelect: RoomCanvasProps['onSelect'];
  onFaces: RoomCanvasProps['onFaces'];
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  const invalidate = useThree((s) => s.invalidate);
  const tileMat = React.useMemo(() => createTileMaterial(), []);
  const paintMat = React.useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.92 }), []);
  React.useEffect(
    () => () => {
      tileMat.dispose();
      paintMat.dispose();
    },
    [tileMat, paintMat],
  );
  const faces = useFaces(look?.source ?? null, onFaces);
  React.useLayoutEffect(() => {
    paintMat.color.set(paint);
    if (look) {
      placeholder ??= placeholderFaces();
      const f = faces ?? placeholder;
      applyTileLook(tileMat, {
        layout: look.layout,
        faces: f.texture,
        imageLongIsX: f.imageLongIsX,
        roughness: look.roughness,
        groutColour: look.groutColour,
        paint,
        tiledHeightMm: look.tiledHeightMm,
      });
    }
    invalidate();
  }, [look, faces, paint, tileMat, paintMat, invalidate]);

  const click = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6) return; // a drag to orbit, not a tap
    e.stopPropagation();
    onSelect(id);
  };
  return (
    <mesh
      {...mesh}
      geometry={geometry}
      material={look ? tileMat : paintMat}
      scale={MM}
      onClick={click}
      receiveShadow
    />
  );
}

const frameMat = new THREE.MeshStandardMaterial({ color: '#F4F2EE', roughness: 0.5 });
const glassMat = new THREE.MeshStandardMaterial({
  color: '#DCEBF2',
  roughness: 0.05,
  transparent: true,
  opacity: 0.25,
});
const unitBox = new THREE.BoxGeometry(1, 1, 1);

/** Trim around an opening, in the wall's local space (metres; x along the wall, z into the room). */
function OpeningTrim({ o }: { o: Opening }) {
  const t = 0.05;
  const d = 0.04;
  const x = o.offsetMm * MM;
  const y = o.sillMm * MM;
  const w = o.widthMm * MM;
  const h = o.heightMm * MM;
  const parts: [number, number, number, number, number, number][] = [
    [x - t / 2, y + h / 2, d / 2, t, h + (o.kind === 'window' ? 2 * t : t), d],
    [x + w + t / 2, y + h / 2, d / 2, t, h + (o.kind === 'window' ? 2 * t : t), d],
    [x + w / 2, y + h + t / 2, d / 2, w + 2 * t, t, d],
  ];
  if (o.kind === 'window') parts.push([x + w / 2, y - t / 2, d, w + 2 * t, t, d * 2]);
  return (
    <group>
      {parts.map(([px, py, pz, sx, sy, sz], i) => (
        <mesh key={i} geometry={unitBox} material={frameMat} position={[px, py, pz]} scale={[sx, sy, sz]} />
      ))}
      {o.kind === 'window' && (
        <mesh
          geometry={unitBox}
          material={glassMat}
          position={[x + w / 2, y + h / 2, -0.02]}
          scale={[w, h, 0.005]}
        />
      )}
    </group>
  );
}

function Room({
  room,
  looks,
  paints,
  onSelect,
  onFaces,
  showCeiling,
  showFixtures,
}: Pick<RoomCanvasProps, 'room' | 'looks' | 'paints' | 'onSelect' | 'onFaces'> & {
  showCeiling: boolean;
  showFixtures: boolean;
}) {
  const openings = React.useMemo(() => validOpenings(room), [room]);
  const floor = React.useMemo(() => floorGeometry(room), [room]);
  const walls = React.useMemo(() => WALLS.map((w) => wallGeometry(room, w, openings)), [room, openings]);
  React.useEffect(
    () => () => {
      floor.dispose();
      walls.forEach((g) => g.dispose());
    },
    [floor, walls],
  );
  const W = room.widthMm * MM;
  const H = room.heightMm * MM;
  return (
    <group>
      <Surface
        id="floor"
        geometry={floor}
        look={looks.floor}
        paint={PLAIN_FLOOR}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0, W]}
        onSelect={onSelect}
        onFaces={onFaces}
      />
      {WALLS.map((w) => {
        const id = wallSurface(w);
        const { position, rotationY } = wallTransform(room, w);
        return (
          <group key={w}>
            <Surface
              id={id}
              geometry={walls[w]}
              look={looks[id]}
              paint={paints[id]}
              position={position}
              rotation={[0, rotationY, 0]}
              onSelect={onSelect}
              onFaces={onFaces}
            />
            <group position={position} rotation={[0, rotationY, 0]} visible={showFixtures}>
              {openings
                .filter((o) => o.wall === w)
                .map((o) => (
                  <OpeningTrim key={o.id} o={o} />
                ))}
            </group>
          </group>
        );
      })}
      {showCeiling && (
        <mesh geometry={floor} rotation={[Math.PI / 2, 0, 0]} position={[0, H, 0]} scale={MM}>
          <meshStandardMaterial color={CEILING} roughness={0.95} />
        </mesh>
      )}
      {showFixtures && <Fixtures room={room} />}
    </group>
  );
}

function Lights({ room, lighting, flat }: { room: RoomSpec; lighting: Lighting; flat: boolean }) {
  const L = room.lengthMm * MM;
  const W = room.widthMm * MM;
  const H = room.heightMm * MM;
  if (flat) {
    // 2D: even light and no reflections, so the surface shows its true colours (ambient π = albedo).
    return <ambientLight intensity={Math.PI} />;
  }
  const c: [number, number, number] = [L / 2, H - 0.1, W / 2];
  const lamps: [number, number, number][] =
    L * W > 9
      ? [
          [L * 0.3, H - 0.15, W * 0.35],
          [L * 0.7, H - 0.15, W * 0.35],
          [L * 0.3, H - 0.15, W * 0.7],
          [L * 0.7, H - 0.15, W * 0.7],
        ]
      : [[L / 2, H - 0.15, W / 2]];
  const evening = lighting === 'evening';
  return (
    <>
      {lighting === 'daylight' && (
        <>
          <hemisphereLight args={['#EEF4FF', '#B7A48C', 0.9]} />
          <ambientLight intensity={0.55} color="#FFFFFF" />
          <directionalLight position={[L * 0.8, H * 2.2, -W * 0.6]} intensity={1.1} color="#FFF3E0" />
          <pointLight position={c} intensity={2} distance={0} decay={2} color="#FFFFFF" />
        </>
      )}
      {evening && (
        <>
          <hemisphereLight args={['#FFE6CC', '#6B5D50', 0.45]} />
          <ambientLight intensity={0.25} color="#FFE2C4" />
          {lamps.map((p, i) => (
            <pointLight
              key={i}
              position={p}
              intensity={10 / Math.sqrt(lamps.length)}
              distance={0}
              decay={2}
              color="#FFD6A8"
            />
          ))}
        </>
      )}
      {lighting === 'cool' && (
        <>
          <hemisphereLight args={['#FFFFFF', '#C9CED4', 1.3]} />
          <ambientLight intensity={0.5} color="#F4F8FF" />
          <directionalLight position={[L / 2, H * 3, W / 2]} intensity={0.7} color="#F4F8FF" />
        </>
      )}
      {/* Reflections: a soft "room" of window, ceiling and walls rather than a bright studio, so glossy floors
          show highlights without washing out the tile. */}
      <Environment resolution={64} frames={1} environmentIntensity={evening ? 0.2 : 0.4}>
        <Lightformer
          form="rect"
          intensity={evening ? 0.5 : 1.6}
          position={[0, 2.5, -6]}
          scale={[5, 2.5, 1]}
          color={evening ? '#FFD6A8' : '#FFFFFF'}
        />
        <Lightformer
          form="rect"
          intensity={0.35}
          position={[0, 8, 0]}
          rotation-x={Math.PI / 2}
          scale={[10, 10, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.3}
          position={[-6, 2, 0]}
          rotation-y={Math.PI / 2}
          scale={[10, 4, 1]}
        />
        <Lightformer
          form="rect"
          intensity={0.3}
          position={[6, 2, 0]}
          rotation-y={-Math.PI / 2}
          scale={[10, 4, 1]}
        />
      </Environment>
    </>
  );
}

function fitZoom(size: { width: number; height: number }, w: number, h: number) {
  return Math.max(1, Math.min(size.width / (w * 1.08), size.height / (h * 1.08)));
}

/** Camera and controls for the current view. Re-applied when the room, view, focus or preset changes. */
function Viewpoint({
  room,
  view,
  focus,
  preset,
  presetNonce,
}: Pick<RoomCanvasProps, 'room' | 'view' | 'focus' | 'preset' | 'presetNonce'>) {
  const size = useThree((s) => s.size);
  const L = room.lengthMm * MM;
  const W = room.widthMm * MM;
  const H = room.heightMm * MM;
  const D = Math.max(L, W);
  const centre = React.useMemo(() => new THREE.Vector3(L / 2, 0, W / 2), [L, W]);

  if (view === '2d') {
    const wall = wallOf(focus);
    const { w, h } = surfaceSize(room, focus);
    const zoom = fitZoom(size, w * MM, h * MM);
    if (wall === null) {
      return (
        <>
          <OrthographicCamera
            key={`floor-${L}-${W}-${presetNonce}`}
            makeDefault
            position={[L / 2, H + 10, W / 2]}
            up={[0, 0, -1]}
            zoom={zoom}
            near={0.01}
            far={100}
            onUpdate={(c) => c.lookAt(L / 2, 0, W / 2)}
          />
          <OrbitControls
            key={`c-floor-${L}-${W}-${presetNonce}`}
            makeDefault
            target={[L / 2, 0, W / 2]}
            enableRotate={false}
          />
        </>
      );
    }
    const mid = wallPoint(room, wall, (wallLength(room, wall) / 2) | 0, room.heightMm / 2);
    const pos = mid.clone().add(wallNormal(room, wall).multiplyScalar(D + 10));
    return (
      <>
        <OrthographicCamera
          key={`${focus}-${L}-${W}-${H}-${presetNonce}`}
          makeDefault
          position={pos.toArray()}
          zoom={zoom}
          near={0.01}
          far={100}
          onUpdate={(c) => c.lookAt(mid)}
        />
        <OrbitControls
          key={`c-${focus}-${L}-${W}-${H}-${presetNonce}`}
          makeDefault
          target={mid.toArray()}
          enableRotate={false}
        />
      </>
    );
  }

  let position: THREE.Vector3;
  let target: THREE.Vector3;
  if (preset === 'top') {
    position = new THREE.Vector3(L / 2, H + D * 0.95, W + D * 0.6);
    target = centre.clone();
  } else if (preset === 'floor') {
    position = new THREE.Vector3(L / 2, 1.25, W * 0.8);
    target = new THREE.Vector3(L / 2, 0, Math.max(0.2, W * 0.8 - 1.2));
  } else {
    const door = room.openings.find((o) => o.kind === 'door' && o.wall === 2);
    const u = door ? door.offsetMm + door.widthMm / 2 : room.lengthMm / 2;
    position = wallPoint(room, 2, u, 1600, 0.3);
    target = new THREE.Vector3(L / 2, 0.9, W / 2);
  }
  const k = `${preset}-${L}-${W}-${H}-${presetNonce}`;
  return (
    <>
      <PerspectiveCamera
        key={k}
        makeDefault
        position={position.toArray()}
        fov={55}
        near={0.03}
        far={200}
        onUpdate={(c) => c.lookAt(target)}
      />
      <OrbitControls
        key={`c-${k}`}
        makeDefault
        target={target.toArray()}
        minDistance={0.3}
        maxDistance={D * 3}
        maxPolarAngle={Math.PI / 2 - 0.03}
        enableDamping={false}
      />
    </>
  );
}

export default function RoomCanvas(props: RoomCanvasProps) {
  const {
    room,
    looks,
    paints,
    lighting,
    view,
    focus,
    preset,
    presetNonce,
    onSelect,
    onFaces,
    fallback,
    handle,
  } = props;
  const [dpr, setDpr] = React.useState(() =>
    typeof window === 'undefined' ? 1 : Math.min(1.75, Math.max(1, window.devicePixelRatio || 1)),
  );
  const is3d = view === '3d';
  // In 2D only the focused surface is drawn, flat.
  const shown = React.useMemo(() => {
    if (is3d) return looks;
    return Object.fromEntries(SURFACE_IDS.map((id) => [id, id === focus ? looks[id] : null])) as typeof looks;
  }, [is3d, looks, focus]);
  const shadowKey = React.useMemo(
    () =>
      JSON.stringify([
        room.type,
        room.lengthMm,
        room.widthMm,
        room.heightMm,
        fixturesFor(room).map((f) => [f.key, f.u]),
      ]),
    [room],
  );
  return (
    <Canvas
      dpr={dpr}
      frameloop="demand"
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => {
        // Neutral tone mapping keeps product colours closer to the photos than filmic curves do.
        gl.toneMapping = THREE.NeutralToneMapping;
        gl.toneMappingExposure = 1;
      }}
      fallback={fallback}
    >
      <color attach="background" args={[BACKGROUND]} />
      <PerformanceMonitor onDecline={() => setDpr(1)} />
      {handle && <Capture handle={handle} />}
      <Viewpoint room={room} view={view} focus={focus} preset={preset} presetNonce={presetNonce} />
      <Lights room={room} lighting={lighting} flat={!is3d} />
      <Room
        room={room}
        looks={shown}
        paints={paints}
        onSelect={onSelect}
        onFaces={onFaces}
        showCeiling={is3d}
        showFixtures={is3d}
      />
      {is3d && (
        <ContactShadows
          key={shadowKey}
          frames={1}
          position={[(room.lengthMm * MM) / 2, 0.003, (room.widthMm * MM) / 2]}
          scale={[room.lengthMm * MM + 0.2, room.widthMm * MM + 0.2]}
          opacity={0.45}
          blur={2.4}
          far={1.2}
          resolution={512}
          color="#1F2328"
        />
      )}
    </Canvas>
  );
}
