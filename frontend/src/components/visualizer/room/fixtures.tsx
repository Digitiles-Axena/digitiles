'use client';
/**
 * Simple fixtures for scale, built from primitives (no downloaded models, so no licences or extra files).
 * Real-world sizes in metres. Fixtures are fixed in v1: the customer cannot move them.
 */
import * as React from 'react';
import * as THREE from 'three';
import { wallLength, type RoomSpec, type RoomType, type WallIndex } from '@/domain/room';
import { MM, wallTransform } from '../engine/room-geometry';

const mat = {
  ceramic: new THREE.MeshStandardMaterial({ color: '#F6F6F3', roughness: 0.12 }),
  wood: new THREE.MeshStandardMaterial({ color: '#8A6648', roughness: 0.6 }),
  lightWood: new THREE.MeshStandardMaterial({ color: '#C9A77F', roughness: 0.55 }),
  fabric: new THREE.MeshStandardMaterial({ color: '#6F7C8A', roughness: 0.95 }),
  linen: new THREE.MeshStandardMaterial({ color: '#EEEBE4', roughness: 0.9 }),
  cushion: new THREE.MeshStandardMaterial({ color: '#C7B39A', roughness: 0.95 }),
  dark: new THREE.MeshStandardMaterial({ color: '#2B2F36', roughness: 0.5 }),
  counter: new THREE.MeshStandardMaterial({ color: '#E9E6E0', roughness: 0.25 }),
  cabinet: new THREE.MeshStandardMaterial({ color: '#D9DDE1', roughness: 0.45 }),
  steel: new THREE.MeshStandardMaterial({ color: '#C9CCD0', roughness: 0.25, metalness: 1 }),
  // A real mirror would reflect the room; a light glossy panel reads as one without rendering reflections.
  mirror: new THREE.MeshStandardMaterial({ color: '#D5DEE4', roughness: 0.05, metalness: 0.2 }),
  glass: new THREE.MeshStandardMaterial({
    color: '#E8F2F5',
    roughness: 0.05,
    transparent: true,
    opacity: 0.18,
  }),
  plant: new THREE.MeshStandardMaterial({ color: '#4F7A45', roughness: 0.8 }),
  pot: new THREE.MeshStandardMaterial({ color: '#B4694A', roughness: 0.8 }),
};
const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
const sphere = new THREE.SphereGeometry(0.5, 20, 14);

type Part = {
  geo: THREE.BufferGeometry;
  mat: THREE.Material;
  pos: [number, number, number];
  size: [number, number, number];
};
/** Box from its min corner, in the fixture's wall space (x along the wall, y up, z out from the wall). */
const B = (m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number): Part => ({
  geo: box,
  mat: m,
  pos: [x + w / 2, y + h / 2, z + d / 2],
  size: [w, h, d],
});
const C = (m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number): Part => ({
  geo: cyl,
  mat: m,
  pos: [x, y + h / 2, z],
  size: [w, h, d],
});
const S = (m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number): Part => ({
  geo: sphere,
  mat: m,
  pos: [x, y, z],
  size: [w, h, d],
});

interface Placed {
  key: string;
  wall: WallIndex;
  /** Left edge along the wall (m) and width; used for fit and door checks. */
  u: number;
  width: number;
  depth: number;
  parts: Part[];
}

function wc(u: number): Omit<Placed, 'wall'> {
  return {
    key: 'wc',
    u,
    width: 0.4,
    depth: 0.7,
    parts: [
      B(mat.ceramic, 0.02, 0.4, 0.02, 0.36, 0.38, 0.17),
      C(mat.ceramic, 0.2, 0, 0.42, 0.34, 0.4, 0.44),
      B(mat.ceramic, 0.03, 0.4, 0.2, 0.34, 0.03, 0.46),
    ],
  };
}

function vanity(u: number): Omit<Placed, 'wall'> {
  return {
    key: 'vanity',
    u,
    width: 0.62,
    depth: 0.47,
    parts: [
      B(mat.wood, 0.01, 0.12, 0, 0.6, 0.68, 0.45),
      B(mat.ceramic, 0, 0.8, 0, 0.62, 0.05, 0.47),
      B(mat.steel, 0.29, 0.85, 0.04, 0.04, 0.18, 0.04),
      B(mat.mirror, 0.06, 1.15, 0.005, 0.5, 0.7, 0.01),
    ],
  };
}

function shower(u: number): Omit<Placed, 'wall'> {
  return {
    key: 'shower',
    u,
    width: 0.9,
    depth: 0.9,
    parts: [
      B(mat.ceramic, 0, 0, 0, 0.9, 0.05, 0.9),
      B(mat.glass, 0.2, 0.05, 0.89, 0.7, 1.95, 0.01),
      B(mat.steel, 0.42, 1.95, 0.0, 0.06, 0.04, 0.3),
      C(mat.steel, 0.45, 1.9, 0.3, 0.2, 0.03, 0.2),
    ],
  };
}

function kitchenRun(len: number): Omit<Placed, 'wall'> {
  const parts: Part[] = [
    B(mat.cabinet, 0, 0.1, 0, len, 0.77, 0.58),
    B(mat.counter, 0, 0.87, 0, len, 0.04, 0.62),
  ];
  if (len >= 1.6) {
    parts.push(B(mat.steel, len * 0.3, 0.905, 0.1, 0.6, 0.01, 0.42)); // sink
    parts.push(B(mat.dark, len * 0.65, 0.91, 0.08, 0.6, 0.01, 0.5)); // hob
  }
  // Wall cabinets leave the splash-back (0.91 to 1.45 m) visible.
  parts.push(B(mat.cabinet, 0, 1.45, 0, len, 0.7, 0.34));
  return { key: 'kitchen', u: 0, width: len, depth: 0.62, parts };
}

function sofa(u: number): Omit<Placed, 'wall'> {
  return {
    key: 'sofa',
    u,
    width: 2,
    depth: 0.9,
    parts: [
      B(mat.fabric, 0, 0.08, 0, 2, 0.34, 0.9),
      B(mat.fabric, 0, 0.42, 0, 2, 0.4, 0.22),
      B(mat.fabric, 0, 0.42, 0, 0.18, 0.2, 0.9),
      B(mat.fabric, 1.82, 0.42, 0, 0.18, 0.2, 0.9),
      B(mat.cushion, 0.25, 0.42, 0.22, 0.7, 0.1, 0.6),
      B(mat.cushion, 1.05, 0.42, 0.22, 0.7, 0.1, 0.6),
      B(mat.lightWood, 0.55, 0, 1.4, 0.9, 0.4, 0.5),
    ],
  };
}

function tvUnit(u: number): Omit<Placed, 'wall'> {
  return {
    key: 'tv',
    u,
    width: 1.6,
    depth: 0.4,
    parts: [B(mat.lightWood, 0, 0.1, 0, 1.6, 0.4, 0.4), B(mat.dark, 0.25, 0.95, 0.02, 1.1, 0.64, 0.04)],
  };
}

function bed(u: number): Omit<Placed, 'wall'> {
  return {
    key: 'bed',
    u,
    width: 2.6,
    depth: 2.05,
    parts: [
      B(mat.wood, 0.5, 0, 0, 1.6, 0.3, 2.05),
      B(mat.wood, 0.5, 0, 0, 1.6, 1.05, 0.06),
      B(mat.linen, 0.53, 0.3, 0.06, 1.54, 0.22, 1.96),
      B(mat.cushion, 0.6, 0.52, 0.12, 0.62, 0.12, 0.38),
      B(mat.cushion, 1.38, 0.52, 0.12, 0.62, 0.12, 0.38),
      B(mat.fabric, 0.52, 0.5, 0.9, 1.56, 0.05, 1.14),
      B(mat.lightWood, 0, 0, 0, 0.45, 0.5, 0.4),
      B(mat.lightWood, 2.15, 0, 0, 0.45, 0.5, 0.4),
    ],
  };
}

function desk(u: number): Omit<Placed, 'wall'> {
  return {
    key: 'desk',
    u,
    width: 1.4,
    depth: 1.2,
    parts: [
      B(mat.lightWood, 0, 0.72, 0, 1.4, 0.03, 0.7),
      B(mat.dark, 0.02, 0, 0.02, 0.04, 0.72, 0.66),
      B(mat.dark, 1.34, 0, 0.02, 0.04, 0.72, 0.66),
      B(mat.dark, 0.5, 0.75, 0.12, 0.5, 0.33, 0.03),
      C(mat.dark, 0.7, 0, 0.95, 0.08, 0.42, 0.08),
      C(mat.fabric, 0.7, 0.42, 0.95, 0.48, 0.06, 0.48),
      B(mat.fabric, 0.48, 0.5, 1.16, 0.44, 0.5, 0.05),
    ],
  };
}

function planter(u: number, key: string): Omit<Placed, 'wall'> {
  return {
    key,
    u,
    width: 0.4,
    depth: 0.4,
    parts: [C(mat.pot, 0.2, 0, 0.2, 0.34, 0.4, 0.34), S(mat.plant, 0.2, 0.68, 0.2, 0.5, 0.6, 0.5)],
  };
}

/** Fixtures for a room type, against walls. Anything that does not fit, or would block a door, is left out. */
export function fixturesFor(room: RoomSpec): Placed[] {
  const L = room.lengthMm * MM;
  const W = room.widthMm * MM;
  const t: RoomType = room.type;
  const out: Placed[] = [];
  const add = (wall: WallIndex, f: Omit<Placed, 'wall'>) => out.push({ ...f, wall });
  if (t === 'bathroom') {
    add(1, shower(0));
    add(0, wc(Math.max(0.1, Math.min(L - 1.4, L / 2 - 0.6))));
    add(3, vanity(W / 2 - 0.31));
  } else if (t === 'kitchen') {
    add(0, kitchenRun(L - 0.05));
  } else if (t === 'living') {
    add(3, sofa(W / 2 - 1));
    add(1, tvUnit(W / 2 - 0.8));
  } else if (t === 'bedroom') {
    add(0, bed(L / 2 - 1.3));
  } else if (t === 'office') {
    add(0, desk(L / 2 - 0.7));
  } else if (t === 'balcony') {
    add(0, planter(0.1, 'planter-1'));
    add(0, planter(L - 0.5, 'planter-2'));
  }
  return out.filter((f) => {
    const len = wallLength(room, f.wall) * MM;
    const across = (f.wall === 0 || f.wall === 2 ? W : L) - 0.6;
    if (f.u < 0 || f.u + f.width > len + 1e-6 || f.depth > across) return false;
    // Leave out a fixture that would block a door, or stand in front of a window above its sill.
    const top = Math.max(...f.parts.map((p) => p.pos[1] + p.size[1] / 2));
    return !room.openings.some(
      (o) =>
        o.wall === f.wall &&
        (o.kind === 'door' || o.sillMm * MM < top) &&
        o.offsetMm * MM < f.u + f.width &&
        f.u < (o.offsetMm + o.widthMm) * MM,
    );
  });
}

export function Fixtures({ room }: { room: RoomSpec }) {
  const placed = React.useMemo(() => fixturesFor(room), [room]);
  return (
    <group>
      {placed.map((f) => {
        const { position, rotationY } = wallTransform(room, f.wall);
        // Wall space: shift along the wall by u.
        const along = new THREE.Vector3(f.u, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationY);
        return (
          <group
            key={f.key}
            position={[position[0] + along.x, position[1], position[2] + along.z]}
            rotation={[0, rotationY, 0]}
          >
            {f.parts.map((p, i) => (
              <mesh key={i} geometry={p.geo} material={p.mat} position={p.pos} scale={p.size} castShadow />
            ))}
          </group>
        );
      })}
    </group>
  );
}
