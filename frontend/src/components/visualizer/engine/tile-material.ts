/**
 * The shared tile material: a three.js MeshStandardMaterial whose base colour and roughness come from a tile layout
 * evaluated per pixel. The GLSL mirrors `src/domain/tiling.ts` (tested there); keep the two in step.
 *
 * Geometry must carry surface coordinates in millimetres in its `uv` attribute (u right, v up, seen from the front).
 */
import * as THREE from 'three';
import { PATTERN_CODE, isSquare, longSide, patternAngle, shortSide, type TileLayout } from '@/domain/tiling';

const HEADER = /* glsl */ `
uniform highp sampler2DArray uFaces;
uniform float uFaceCount;
uniform float uLong;
uniform float uShort;
uniform float uGrout;
uniform int uPattern;
uniform float uAngle;
uniform vec2 uOffset;
uniform float uLongIsX;
uniform float uRandom;
uniform float uSquare;
uniform vec3 uGroutColor;
uniform float uTileRough;
uniform vec3 uPaint;
uniform float uTiledHeight;
uniform sampler2D uShadeMap;
uniform float uShadeOn;
uniform vec2 uViewport;
uniform float uShadeRef;
uniform float uShadeStrength;
uniform float uExposure;
uniform sampler2D uMaskMap;
uniform float uMaskOn;
uniform sampler2D uDepthMap;
uniform float uDepthOn;
uniform mat4 uDepthUv;
varying vec2 vTileP;

uint tHash32(uint x) {
  x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; x ^= x >> 16u;
  return x;
}
uint tTileHash(ivec3 id, uint salt) {
  uint a = uint(id.x) * 73856093u;
  uint b = uint(id.y) * 19349663u;
  uint c = uint(id.z) * 83492791u;
  return tHash32(a ^ b ^ c ^ salt);
}
float tMod(float a, float n) { return a - n * floor(a / n); }

void tTileCell(vec2 q, out ivec3 id, out vec2 o, out vec2 sz, out bool vert) {
  float g = max(0.0, uGrout);
  float L = uLong + g;
  float S = uShort + g;
  vert = false;
  if (uPattern != 4) {
    float j = floor(q.y / S);
    float n = uPattern == 1 ? 2.0 : (uPattern == 2 ? 3.0 : 1.0);
    float shift = tMod(j, n) / n * L;
    float i = floor((q.x - shift) / L);
    id = ivec3(int(i), int(j), 0);
    o = vec2(i * L + shift, j * S);
    sz = vec2(L, S);
    return;
  }
  // Mirrors cellAt() in src/domain/tiling.ts: two candidate rows per tile kind, one column each.
  float d = q.x - q.y;
  float rh = floor((d + S) / (2.0 * L));
  for (int k = 0; k < 2; k++) {
    float r = rh - float(k);
    float s = floor((q.y + r * L) / S);
    vec2 h = vec2(s * S + r * L, s * S - r * L);
    if (q.x >= h.x && q.x < h.x + L && q.y >= h.y && q.y < h.y + S) {
      id = ivec3(int(s), int(r), 0); o = h; sz = vec2(L, S); return;
    }
  }
  float rv = floor((d - L + S) / (2.0 * L));
  for (int k = 0; k < 2; k++) {
    float r = rv - float(k);
    float s = floor((q.x - r * L - L) / S);
    vec2 v = vec2(s * S + r * L + L, s * S - r * L + S - L);
    if (q.x >= v.x && q.x < v.x + S && q.y >= v.y && q.y < v.y + L) {
      id = ivec3(int(s), int(r), 1); o = v; sz = vec2(S, L); vert = true; return;
    }
  }
  // Rounding exactly on a border: an empty cell, drawn as grout.
  id = ivec3(0); o = q; sz = vec2(0.0);
}
`;

const MAP = /* glsl */ `
  vec2 tP = vTileP;
  vec2 tD = tP - uOffset;
  float tCa = cos(-uAngle);
  float tSa = sin(-uAngle);
  vec2 tQ = vec2(tD.x * tCa - tD.y * tSa, tD.x * tSa + tD.y * tCa);
  // Derivatives first, in uniform control flow.
  vec2 tQx = dFdx(tQ);
  vec2 tQy = dFdy(tQ);
  float tFw = length(fwidth(tQ));
  float tFv = fwidth(tP.y);

  ivec3 tId; vec2 tO; vec2 tSz; bool tVert;
  tTileCell(tQ, tId, tO, tSz, tVert);
  float tG = max(0.0, uGrout);
  vec2 tL = tQ - tO - vec2(0.5 * tG);
  vec2 tW = max(tSz - vec2(tG), vec2(1e-3));
  float tEdge = min(min(tL.x, tW.x - tL.x), min(tL.y, tW.y - tL.y));

  float tAlong; float tAcross; vec2 tDAlong; vec2 tDAcross;
  if (tVert) {
    tAlong = tL.y / tW.y; tAcross = 1.0 - tL.x / tW.x;
    tDAlong = vec2(0.0, 1.0 / tW.y); tDAcross = vec2(-1.0 / tW.x, 0.0);
  } else {
    tAlong = tL.x / tW.x; tAcross = tL.y / tW.y;
    tDAlong = vec2(1.0 / tW.x, 0.0); tDAcross = vec2(0.0, 1.0 / tW.y);
  }

  float tFace = float(tTileHash(tId, 0x9e3779b9u) % uint(max(1.0, uFaceCount)));
  int tTurns = 0;
  if (uRandom > 0.5) {
    uint th = tTileHash(tId, 0x85ebca6bu);
    tTurns = uSquare > 0.5 ? int(th % 4u) : int(th % 2u) * 2;
  }
  for (int k = 0; k < 3; k++) {
    if (k >= tTurns) break;
    float na = tAcross; tAcross = 1.0 - tAlong; tAlong = na;
    vec2 nd = tDAcross; tDAcross = -tDAlong; tDAlong = nd;
  }

  vec2 tUv; vec2 tGU; vec2 tGV;
  if (uLongIsX > 0.5) { tUv = vec2(tAlong, 1.0 - tAcross); tGU = tDAlong; tGV = -tDAcross; }
  else { tUv = vec2(1.0 - tAcross, 1.0 - tAlong); tGU = -tDAcross; tGV = -tDAlong; }
  vec2 tDx = vec2(dot(tGU, tQx), dot(tGV, tQx));
  vec2 tDy = vec2(dot(tGU, tQy), dot(tGV, tQy));
  vec3 tTex = textureGrad(uFaces, vec3(clamp(tUv, 0.0, 1.0), tFace), tDx, tDy).rgb;

  // Slight darkening at the tile edge (bevel), faded out when it is smaller than a pixel.
  float tShade = mix(0.84, 1.0, smoothstep(0.0, 1.2, tEdge));
  tShade = mix(tShade, 1.0, smoothstep(0.6, 2.4, tFw));
  vec3 tRgb = tTex * tShade;

  float tGm = 0.0;
  if (tG > 0.0) {
    // Grout as a line along the cell border (edge = -g/2). A line thinner than a pixel is drawn one pixel wide
    // at reduced strength (its pixel coverage), so it stays visible without aliasing into a hard stair-step.
    float halfW = 0.5 * max(tG, tFw);
    float strength = min(1.0, tG / max(tFw, 1e-4));
    tGm = strength * (1.0 - smoothstep(halfW - 0.5 * tFw, halfW + 0.5 * tFw, abs(tEdge + 0.5 * tG)));
    // Far away (a pixel covers a good part of a tile): use the grout's average share to avoid moire.
    float share = 1.0 - (tW.x * tW.y) / (tSz.x * tSz.y);
    tGm = mix(tGm, share, smoothstep(0.15 * min(tSz.x, tSz.y), 0.4 * min(tSz.x, tSz.y), tFw));
  }
  vec3 tCol = mix(tRgb, uGroutColor, tGm);
  float tPm = uTiledHeight > 0.0 ? smoothstep(uTiledHeight - 0.5 * tFv, uTiledHeight + 0.5 * tFv, tP.y) : 0.0;
  tCol = mix(tCol, uPaint, tPm);
  diffuseColor.rgb *= tCol;
  float tRough = mix(mix(uTileRough, 0.95, tGm), 0.92, tPm);
`;

/**
 * Photo mode: carries the photo's light onto the tiles. The shade map holds the photo's blurred linear luminance
 * (stored as its square root); dividing by the surface's mean keeps shadows and light falloff without changing the
 * tile's own colour. Glossy tiles also keep some of the photo's bright spots, as a soft highlight.
 */
const SHADE = /* glsl */ `
  if (uShadeOn > 0.5) {
    float sL = texture2D(uShadeMap, gl_FragCoord.xy / uViewport).r;
    sL *= sL;
    float sRatio = clamp(sL / max(uShadeRef, 1e-3), 0.12, 1.4);
    float sK = mix(1.0, sRatio, uShadeStrength) * mix(1.0, uExposure, uShadeStrength);
    float sHi = (1.0 - tRough) * smoothstep(1.05, 1.4, sRatio) * 0.25 * uShadeStrength;
    gl_FragColor.rgb = gl_FragColor.rgb * sK + vec3(sHi * min(sL, 1.0));
  }
  // Photo mode: only where the surface was detected (furniture and other objects show through).
  if (uMaskOn > 0.5) {
    float mA = texture2D(uMaskMap, gl_FragCoord.xy / uViewport).r;
    if (mA < 0.04) discard;
    gl_FragColor.a *= smoothstep(0.04, 0.96, mA);
  }
  // Live AR: real things nearer than the tile (feet, furniture) hide it. The depth map holds metres along the
  // camera axis; normalized view coordinates start at the top left, gl_FragCoord at the bottom left.
  if (uDepthOn > 0.5) {
    vec2 dNv = vec2(gl_FragCoord.x / uViewport.x, 1.0 - gl_FragCoord.y / uViewport.y);
    vec2 dUv = (uDepthUv * vec4(dNv, 0.0, 1.0)).xy;
    float dReal = texture2D(uDepthMap, dUv).r;
    if (dReal > 0.0) {
      float dVis = smoothstep(-0.04, 0.04, dReal - vViewPosition.z);
      if (dVis < 0.02) discard;
      gl_FragColor.a *= dVis;
    }
  }
`;

export interface TileUniforms {
  [name: string]: THREE.IUniform;
}

export interface TileLook {
  layout: TileLayout;
  faces: THREE.DataArrayTexture;
  imageLongIsX: boolean;
  /** 0..1; lower is shinier. */
  roughness: number;
  groutColour: string;
  /** Wall paint above a dado; ignored when `tiledHeightMm` is null. */
  paint: string;
  tiledHeightMm: number | null;
}

const linear = (hex: string) => new THREE.Color(hex);

export function createTileMaterial(): THREE.MeshStandardMaterial & { userData: { uniforms: TileUniforms } } {
  const uniforms: TileUniforms = {
    uFaces: { value: null },
    uFaceCount: { value: 1 },
    uLong: { value: 600 },
    uShort: { value: 600 },
    uGrout: { value: 2 },
    uPattern: { value: 0 },
    uAngle: { value: 0 },
    uOffset: { value: new THREE.Vector2() },
    uLongIsX: { value: 1 },
    uRandom: { value: 0 },
    uSquare: { value: 1 },
    uGroutColor: { value: new THREE.Color('#9EA3A9') },
    uTileRough: { value: 0.5 },
    uPaint: { value: new THREE.Color('#F2EFE9') },
    uTiledHeight: { value: 0 },
    uShadeMap: { value: null },
    uShadeOn: { value: 0 },
    uViewport: { value: new THREE.Vector2(1, 1) },
    uShadeRef: { value: 0.25 },
    uShadeStrength: { value: 0 },
    uExposure: { value: 1 },
    uMaskMap: { value: null },
    uMaskOn: { value: 0 },
    uDepthMap: { value: null },
    uDepthOn: { value: 0 },
    uDepthUv: { value: new THREE.Matrix4() },
  };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0 });
  m.userData.uniforms = uniforms;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vTileP;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvTileP = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${HEADER}`)
      .replace('#include <map_fragment>', MAP)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRough;')
      .replace('#include <tonemapping_fragment>', `${SHADE}\n#include <tonemapping_fragment>`);
  };
  m.customProgramCacheKey = () => 'digitiles-tile-v4';
  return m as THREE.MeshStandardMaterial & { userData: { uniforms: TileUniforms } };
}

export function applyTileLook(m: ReturnType<typeof createTileMaterial>, look: TileLook) {
  const u = m.userData.uniforms;
  const { layout } = look;
  u.uFaces.value = look.faces;
  u.uFaceCount.value = Math.max(1, look.faces.image.depth);
  u.uLong.value = longSide(layout);
  u.uShort.value = shortSide(layout);
  u.uGrout.value = Math.max(0, layout.groutMm);
  u.uPattern.value = PATTERN_CODE[layout.pattern];
  u.uAngle.value = (patternAngle(layout.pattern, layout.orientation) * Math.PI) / 180;
  (u.uOffset.value as THREE.Vector2).set(layout.offsetU, layout.offsetV);
  u.uLongIsX.value = look.imageLongIsX ? 1 : 0;
  u.uRandom.value = layout.randomRotation ? 1 : 0;
  u.uSquare.value = isSquare(layout) ? 1 : 0;
  (u.uGroutColor.value as THREE.Color).copy(linear(look.groutColour));
  u.uTileRough.value = look.roughness;
  (u.uPaint.value as THREE.Color).copy(linear(look.paint));
  u.uTiledHeight.value = look.tiledHeightMm ?? 0;
}

export interface PhotoShade {
  map: THREE.Texture;
  /** Mean linear luminance of the photo inside this surface's outline. */
  ref: number;
  /** 0..1: how much of the photo's light to carry over. */
  strength: number;
}

/** Limits the tiles to a detected area (a screen-space mask texture), or removes the limit with null. */
export function applyPhotoMask(m: ReturnType<typeof createTileMaterial>, mask: THREE.Texture | null) {
  const u = m.userData.uniforms;
  u.uMaskMap.value = mask;
  u.uMaskOn.value = mask ? 1 : 0;
  if (m.transparent !== !!mask) {
    m.transparent = !!mask;
    m.needsUpdate = true;
  }
}

/** Turns photo shading on (or off with null). `uViewport` must be kept at the drawing-buffer size. */
export function applyPhotoShade(m: ReturnType<typeof createTileMaterial>, shade: PhotoShade | null) {
  const u = m.userData.uniforms;
  u.uShadeOn.value = shade ? 1 : 0;
  if (!shade) return;
  u.uShadeMap.value = shade.map;
  u.uShadeRef.value = Math.max(0.005, shade.ref);
  u.uShadeStrength.value = shade.strength;
  // A dim photo makes the tiles somewhat dimmer too (half the difference to a normally lit surface).
  u.uExposure.value = Math.min(1.1, Math.max(0.55, Math.sqrt(shade.ref / 0.25)));
}

export interface DepthOcclusion {
  /** Depth in metres (red channel), rows from the top of the view. */
  map: THREE.Texture;
  /** Normalized view coordinates → depth map coordinates (`normDepthBufferFromNormView`). */
  uvTransform: THREE.Matrix4;
}

/**
 * Live AR: hides the tiles behind real objects, or removes that with null. `uViewport` must be kept at the
 * drawing-buffer size.
 */
export function applyDepthOcclusion(m: ReturnType<typeof createTileMaterial>, depth: DepthOcclusion | null) {
  const u = m.userData.uniforms;
  u.uDepthOn.value = depth ? 1 : 0;
  if (depth) {
    u.uDepthMap.value = depth.map;
    (u.uDepthUv.value as THREE.Matrix4).copy(depth.uvTransform);
  }
  if (m.transparent !== !!depth) {
    m.transparent = !!depth;
    m.needsUpdate = true;
  }
}
