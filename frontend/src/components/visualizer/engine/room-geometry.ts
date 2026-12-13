/**
 * Generated room geometry. Shapes are built in millimetres in surface coordinates (u right, v up), so
 * ShapeGeometry's uv attribute is the (u, v) the tile material expects. Meshes are scaled by 0.001 to metres.
 */
import * as THREE from 'three';
import { wallLength, type Opening, type RoomSpec, type WallIndex } from '@/domain/room';

export const MM = 0.001;

/** Floor rectangle (u along +x, v towards the back wall). */
export function floorGeometry(room: RoomSpec) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(room.lengthMm, 0);
  s.lineTo(room.lengthMm, room.widthMm);
  s.lineTo(0, room.widthMm);
  s.closePath();
  return new THREE.ShapeGeometry(s);
}

/**
 * A wall outline with door notches cut from the bottom edge and windows as holes.
 * Doors are notches (not holes) because a hole touching the outline does not triangulate reliably.
 */
export function wallGeometry(room: RoomSpec, wall: WallIndex, openings: Opening[]) {
  const len = wallLength(room, wall);
  const H = room.heightMm;
  const mine = openings.filter((o) => o.wall === wall);
  const doors = mine.filter((o) => o.kind === 'door').sort((a, b) => a.offsetMm - b.offsetMm);
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  for (const d of doors) {
    s.lineTo(d.offsetMm, 0);
    s.lineTo(d.offsetMm, d.heightMm);
    s.lineTo(d.offsetMm + d.widthMm, d.heightMm);
    s.lineTo(d.offsetMm + d.widthMm, 0);
  }
  s.lineTo(len, 0);
  s.lineTo(len, H);
  s.lineTo(0, H);
  s.closePath();
  for (const w of mine.filter((o) => o.kind === 'window')) {
    const h = new THREE.Path();
    h.moveTo(w.offsetMm, w.sillMm);
    h.lineTo(w.offsetMm, w.sillMm + w.heightMm);
    h.lineTo(w.offsetMm + w.widthMm, w.sillMm + w.heightMm);
    h.lineTo(w.offsetMm + w.widthMm, w.sillMm);
    h.closePath();
    s.holes.push(h);
  }
  return new THREE.ShapeGeometry(s);
}

/** Position (metres) and Y rotation that put a wall's shape in place, facing into the room. */
export function wallTransform(
  room: RoomSpec,
  wall: WallIndex,
): { position: [number, number, number]; rotationY: number } {
  const L = room.lengthMm * MM;
  const W = room.widthMm * MM;
  switch (wall) {
    case 0:
      return { position: [0, 0, 0], rotationY: 0 };
    case 1:
      return { position: [L, 0, 0], rotationY: -Math.PI / 2 };
    case 2:
      return { position: [L, 0, W], rotationY: Math.PI };
    default:
      return { position: [0, 0, W], rotationY: Math.PI / 2 };
  }
}

/** A point on a wall (u, v in mm, plus `out` metres towards the room) in room coordinates (metres). */
export function wallPoint(room: RoomSpec, wall: WallIndex, u: number, v: number, out = 0): THREE.Vector3 {
  const { position, rotationY } = wallTransform(room, wall);
  const p = new THREE.Vector3(u * MM, v * MM, out);
  p.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationY);
  return p.add(new THREE.Vector3(...position));
}

/** Inward normal of a wall. */
export function wallNormal(room: RoomSpec, wall: WallIndex): THREE.Vector3 {
  return new THREE.Vector3(0, 0, 1).applyAxisAngle(
    new THREE.Vector3(0, 1, 0),
    wallTransform(room, wall).rotationY,
  );
}
