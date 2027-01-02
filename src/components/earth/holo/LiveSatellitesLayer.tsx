import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { ReactElement, RefObject } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  Matrix4,
  NormalBlending,
  Vector3,
} from "three";
import type {
  Camera,
  Group,
  InstancedMesh,
  InterleavedBufferAttribute,
  LineSegments as ThreeLineSegments,
  PerspectiveCamera,
} from "three";

import { HOLO_CYAN } from "@/lib/earth-config";
import { EARTH_OCCLUSION_RADIUS, latLngToLocal } from "@/lib/geo/coordinates";
import { sampleSatelliteOrbitPoints } from "@/lib/satellites/orbital-math";
import type { SatelliteBufferStore } from "@/lib/satellites/satellite-store";
import { colorUniform } from "./uniforms";
import type { SharedUniforms } from "./uniforms";

const MAX_ORBIT_VERTICES = 204;
const TAP_MAX_MOVE_PX = 6;
const TAP_MAX_DURATION_MS = 450;

function isPerspectiveCamera(cam: Camera): cam is PerspectiveCamera {
  return "isPerspectiveCamera" in cam && cam.isPerspectiveCamera === true;
}

function isBufferAttr(
  attr: BufferAttribute | InterleavedBufferAttribute | undefined,
): attr is BufferAttribute {
  return attr !== undefined && "isBufferAttribute" in attr && attr.isBufferAttribute === true;
}

// Compact volumetric 3D satellite bus prism + dual solar array wings aligned with orbital velocity (+Y).
function buildSatelliteGlyph(): BufferGeometry {
  const b = 0.23;
  const z0 = -0.17;
  const z1 = 0.17;
  const vertices = new Float32Array([
    // Top face (+Z)
    -b, b, z1,  -b, -b, z1,  b, -b, z1,
    -b, b, z1,   b, -b, z1,  b, b, z1,
    // Bottom face (-Z)
    -b, b, z0,   b, -b, z0, -b, -b, z0,
    -b, b, z0,   b, b, z0,   b, -b, z0,
    // Front (+Y)
    -b, b, z1,   b, b, z1,   b, b, z0,
    -b, b, z1,   b, b, z0,  -b, b, z0,
    // Back (-Y)
    -b, -b, z1, -b, -b, z0,  b, -b, z0,
    -b, -b, z1,  b, -b, z0,  b, -b, z1,
    // Left (+X/-X sides)
    -b, b, z1,  -b, b, z0,  -b, -b, z0,
    -b, b, z1,  -b, -b, z0, -b, -b, z1,
    b, b, z1,    b, -b, z0,  b, b, z0,
    b, b, z1,    b, -b, z1,  b, -b, z0,
    // Left solar array wing
    -0.33, 0.17, 0.03,  -0.94, 0.17, -0.02,  -0.94, -0.17, -0.02,
    -0.33, 0.17, 0.03,  -0.94, -0.17, -0.02, -0.33, -0.17, 0.03,
    // Right solar array wing
    0.33, 0.17, 0.03,    0.94, -0.17, -0.02,  0.94, 0.17, -0.02,
    0.33, 0.17, 0.03,    0.33, -0.17, 0.03,   0.94, -0.17, -0.02,
  ]);
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

export const SATELLITE_POWER_BASE = 0.0135;
export const SATELLITE_POWER_EXPONENT = 0.45;
export const SATELLITE_ANGULAR_CAP = 0.026;
export const SATELLITE_WORLD_CAP = 0.028;
export const SATELLITE_SELECTED_MAX_ANGULAR = 0.052;
const SATELLITE_NEAR_CLIP_DIST = 0.1;
const SATELLITE_NEAR_FADE_DIST = 0.16;
export const SATELLITE_SELECTED_MIN_DIST = 0.04;

export function computeSatelliteInstanceScale(
  distToCamera: number,
  isSelected: boolean,
  sizeMultiplier = 1.0,
): number {
  const clampedMult = Number.isFinite(sizeMultiplier)
    ? Math.max(0.5, Math.min(2.0, sizeMultiplier))
    : 1.0;

  if (isSelected) {
    const safeDist = Math.max(
      SATELLITE_SELECTED_MIN_DIST,
      Number.isFinite(distToCamera) ? distToCamera : SATELLITE_SELECTED_MIN_DIST,
    );
    const raw = SATELLITE_POWER_BASE * safeDist ** SATELLITE_POWER_EXPONENT;
    const angularCap = safeDist * SATELLITE_ANGULAR_CAP;
    const base = Math.min(raw, angularCap, SATELLITE_WORLD_CAP) * clampedMult;
    return Math.min(base * 1.45, safeDist * SATELLITE_SELECTED_MAX_ANGULAR);
  }

  if (!Number.isFinite(distToCamera) || distToCamera <= SATELLITE_NEAR_CLIP_DIST) {
    return 0;
  }
  let nearFade = 1.0;
  if (distToCamera < SATELLITE_NEAR_FADE_DIST) {
    const t =
      (distToCamera - SATELLITE_NEAR_CLIP_DIST) /
      (SATELLITE_NEAR_FADE_DIST - SATELLITE_NEAR_CLIP_DIST);
    nearFade = t * t * (3 - 2 * t);
  }
  const raw = SATELLITE_POWER_BASE * distToCamera ** SATELLITE_POWER_EXPONENT;
  const angularCap = distToCamera * SATELLITE_ANGULAR_CAP;
  return Math.min(raw, angularCap, SATELLITE_WORLD_CAP) * clampedMult * nearFade;
}

function buildOrbitGeometry(): BufferGeometry {
  const geo = new BufferGeometry();
  const pos = new BufferAttribute(new Float32Array(MAX_ORBIT_VERTICES * 3), 3);
  pos.setUsage(DynamicDrawUsage);
  const alpha = new BufferAttribute(new Float32Array(MAX_ORBIT_VERTICES), 1);
  alpha.setUsage(DynamicDrawUsage);
  geo.setAttribute("position", pos);
  geo.setAttribute("aAlpha", alpha);
  geo.setDrawRange(0, 0);
  return geo;
}

const satVertex = `
  attribute float aSelected;
  attribute float aRegime;
  varying float vSelected;
  varying float vRegime;
  varying float vShade;
  varying float vBusMask;
  void main() {
    vSelected = aSelected;
    vRegime = aRegime;
    vBusMask = 1.0 - smoothstep(0.24, 0.36, abs(position.x));
    vec3 facetWorld = normalize(mat3(instanceMatrix) * normal);
    vec3 facetView = normalize(normalMatrix * facetWorld);
    vShade = 0.62 + 0.38 * max(0.0, dot(facetView, normalize(vec3(0.4, 0.6, 0.7))));
    vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const satFragment = `
  uniform vec3 uSatelliteColor;
  uniform float uDetail;
  uniform float uTone;
  uniform float uTime;
  varying float vSelected;
  varying float vRegime;
  varying float vShade;
  varying float vBusMask;
  void main() {
    float reveal = smoothstep(0.45, 1.0, uDetail);
    if (reveal <= 0.01) discard;
    float isMeo = 1.0 - smoothstep(0.2, 0.6, abs(vRegime - 1.0));
    float isGeo = 1.0 - smoothstep(0.2, 0.6, abs(vRegime - 2.0));
    float isHeo = smoothstep(2.4, 2.8, vRegime);
    vec3 regimeTint = uSatelliteColor;
    regimeTint = mix(regimeTint, mix(uSatelliteColor, vec3(0.38, 0.72, 1.0), 0.42), isMeo);
    regimeTint = mix(regimeTint, mix(uSatelliteColor, vec3(0.78, 0.96, 1.0), 0.38), isGeo);
    regimeTint = mix(regimeTint, mix(uSatelliteColor, vec3(0.62, 0.74, 1.0), 0.45), isHeo);
    float pulse = 0.88 + 0.12 * sin(uTime * 4.0);
    vec3 busCol = mix(regimeTint * 0.82, mix(regimeTint, vec3(0.94, 0.99, 1.0), 0.45), vBusMask);
    vec3 col = mix(busCol * vShade, vec3(0.95, 1.0, 1.0) * pulse, vSelected);
    float alpha = mix(0.96, 1.0, vSelected) * reveal * (0.65 + 0.35 * uTone);
    if (alpha <= 0.08) discard;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

const satRearVertex = `
  attribute float aSelected;
  varying float vSelected;
  varying float vBehindEarth;
  void main() {
    vSelected = aSelected;
    vec3 centerWorld = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec3 segD = centerWorld - cameraPosition;
    float segLenSq = max(dot(segD, segD), 1e-8);
    float tClose = clamp(-dot(cameraPosition, segD) / segLenSq, 0.0, 1.0);
    float closestR = length(cameraPosition + segD * tClose);
    vBehindEarth = 1.0 - smoothstep(0.984, 0.997, closestR);
    vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const satRearFragment = `
  uniform vec3 uSatelliteColor;
  uniform float uDetail;
  uniform float uTone;
  uniform float uRearSatelliteOpacity;
  varying float vSelected;
  varying float vBehindEarth;
  void main() {
    if (uRearSatelliteOpacity <= 0.01 || vBehindEarth <= 0.01) discard;
    float reveal = smoothstep(0.45, 1.0, uDetail);
    if (reveal <= 0.01) discard;
    vec3 col = mix(uSatelliteColor, vec3(0.24, 0.78, 1.0), 0.38);
    col = mix(col, vec3(0.78, 0.97, 1.0), vSelected * 0.65);
    float alpha = mix(0.92, 1.0, vSelected) * vBehindEarth * clamp(uRearSatelliteOpacity, 0.0, 1.0) * reveal * (0.65 + 0.35 * uTone);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

const orbitRearVertex = `
  attribute float aAlpha;
  varying float vAlpha;
  varying vec3 vWorldPos;
  void main() {
    vAlpha = aAlpha;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const orbitRearFragment = `
  uniform vec3 uTrajectoryColor;
  uniform float uDetail;
  uniform float uTone;
  uniform float uTrajectoryOpacity;
  uniform float uRearOrbitOpacity;
  varying float vAlpha;
  varying vec3 vWorldPos;
  void main() {
    if (uTrajectoryOpacity <= 0.01 || uRearOrbitOpacity <= 0.01) discard;
    vec3 segD = vWorldPos - cameraPosition;
    float segLenSq = max(dot(segD, segD), 1e-8);
    float tClose = clamp(-dot(cameraPosition, segD) / segLenSq, 0.0, 1.0);
    float closestR = length(cameraPosition + segD * tClose);
    float behindEarth = 1.0 - smoothstep(0.984, 0.997, closestR);
    if (behindEarth <= 0.01) discard;
    float reveal = smoothstep(0.45, 1.0, uDetail);
    vec3 col = mix(uTrajectoryColor * 0.68, vec3(0.18, 0.7, 0.95), 0.38);
    float op = clamp(uTrajectoryOpacity, 0.0, 2.0) * clamp(uRearOrbitOpacity, 0.0, 1.0);
    float alpha = vAlpha * reveal * 0.75 * (0.55 + 0.45 * uTone) * op * behindEarth;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

const orbitVertex = `
  attribute float aAlpha;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const orbitFragment = `
  uniform vec3 uTrajectoryColor;
  uniform float uDetail;
  uniform float uTone;
  uniform float uTrajectoryOpacity;
  varying float vAlpha;
  void main() {
    if (uTrajectoryOpacity <= 0.01) discard;
    float reveal = smoothstep(0.45, 1.0, uDetail);
    vec3 col = mix(uTrajectoryColor * 0.65, uTrajectoryColor, vAlpha);
    float op = clamp(uTrajectoryOpacity, 0.0, 2.0);
    float alpha = vAlpha * reveal * 0.65 * (0.45 + 0.55 * uTone) * op;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

const scratchInvSpin = new Matrix4();
const scratchRayOrigin = new Vector3();
const scratchRayDir = new Vector3();
const scratchCamLocal = new Vector3();
const scratchUp = new Vector3();
const scratchRight = new Vector3();
const scratchFwd = new Vector3();
const scratchWorldUp = new Vector3(0, 1, 0);
const scratchAltUp = new Vector3(1, 0, 0);

function pickSatelliteFromNdc(params: {
  ndcX: number;
  ndcY: number;
  camera: PerspectiveCamera;
  spinMatrixWorld: Matrix4;
  viewportHeightCss: number;
  store: SatelliteBufferStore;
  thresholdPx: number;
}): string | null {
  const { ndcX, ndcY, camera, spinMatrixWorld, viewportHeightCss, store, thresholdPx } = params;
  if (store.count <= 0 || viewportHeightCss <= 0) {
    return null;
  }
  scratchRayOrigin.setFromMatrixPosition(camera.matrixWorld);
  scratchRayDir.set(ndcX, ndcY, 0.5).unproject(camera).sub(scratchRayOrigin).normalize();

  scratchInvSpin.copy(spinMatrixWorld).invert();
  scratchRayOrigin.applyMatrix4(scratchInvSpin);
  scratchRayDir.transformDirection(scratchInvSpin).normalize();

  const ox = scratchRayOrigin.x;
  const oy = scratchRayOrigin.y;
  const oz = scratchRayOrigin.z;
  const dx = scratchRayDir.x;
  const dy = scratchRayDir.y;
  const dz = scratchRayDir.z;

  const b = ox * dx + oy * dy + oz * dz;
  const cEarth = ox * ox + oy * oy + oz * oz - EARTH_OCCLUSION_RADIUS * EARTH_OCCLUSION_RADIUS;
  const discEarth = b * b - cEarth;
  const tEarth = discEarth >= 0 ? -b - Math.sqrt(discEarth) : null;

  const halfFovTan = Math.tan(((camera.fov * 0.5) * Math.PI) / 180);
  const pxPerRad = viewportHeightCss / (2 * halfFovTan);

  let bestPx = thresholdPx;
  let bestId: string | null = null;

  for (let i = 0; i < store.count; i += 1) {
    const px = store.posX[i] ?? 0;
    const py = store.posY[i] ?? 0;
    const pz = store.posZ[i] ?? 0;
    const vx = px - ox;
    const vy = py - oy;
    const vz = pz - oz;
    const tProj = vx * dx + vy * dy + vz * dz;
    if (tProj <= 0 || (tEarth !== null && tProj > tEarth + 0.02)) {
      continue;
    }
    const cx = vy * dz - vz * dy;
    const cy = vz * dx - vx * dz;
    const cz = vx * dy - vy * dx;
    const perp = Math.hypot(cx, cy, cz);
    const distPx = (perp / tProj) * pxPerRad;
    if (distPx < bestPx) {
      const el = store.getElementAt(i);
      if (el !== null) {
        bestPx = distPx;
        bestId = el.noradId;
      }
    }
  }
  return bestId;
}

export function LiveSatellitesLayer({
  enabled,
  shared,
  store,
  spinRef,
  selectedId,
  markerScale = 1.0,
  rearSatelliteOpacity = 0.3,
  rearOrbitOpacity = 0.38,
  onSelectSatellite,
}: {
  enabled: boolean;
  shared: SharedUniforms;
  store: SatelliteBufferStore;
  spinRef: RefObject<Group | null>;
  selectedId: string | null;
  markerScale?: number | undefined;
  rearSatelliteOpacity?: number | undefined;
  rearOrbitOpacity?: number | undefined;
  onSelectSatellite: (noradId: string | null) => void;
}): ReactElement | null {
  const meshRef = useRef<InstancedMesh>(null);
  const rearMeshRef = useRef<InstancedMesh>(null);
  const orbitRef = useRef<ThreeLineSegments>(null);
  const rearOrbitRef = useRef<ThreeLineSegments>(null);
  const lastOrbitTargetRef = useRef<{ id: string | null; atMs: number; ringVertices: number }>({
    id: null,
    atMs: 0,
    ringVertices: 0,
  });
  const { camera, gl } = useThree();

  const { glyphGeo, selectedAttr, regimeAttr } = useMemo(() => {
    const geo = buildSatelliteGlyph();
    const attr = new InstancedBufferAttribute(new Float32Array(store.maxCapacity), 1);
    attr.setUsage(DynamicDrawUsage);
    const regime = new InstancedBufferAttribute(new Float32Array(store.maxCapacity), 1);
    regime.setUsage(DynamicDrawUsage);
    geo.setAttribute("aSelected", attr);
    geo.setAttribute("aRegime", regime);
    return { glyphGeo: geo, selectedAttr: attr, regimeAttr: regime };
  }, [store.maxCapacity]);
  const orbitGeo = useMemo(buildOrbitGeometry, []);

  const satUniforms = useMemo(
    () => ({
      uSatelliteColor: colorUniform("#7de8ff"),
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uTime: shared.uTime,
    }),
    [shared],
  );

  const rearSatUniforms = useMemo(
    () => ({
      uSatelliteColor: colorUniform("#7de8ff"),
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uRearSatelliteOpacity: shared.uRearSatelliteOpacity,
    }),
    [shared],
  );

  const rearOrbitUniforms = useMemo(
    () => ({
      uTrajectoryColor: colorUniform(HOLO_CYAN),
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uTrajectoryOpacity: shared.uTrajectoryOpacity,
      uRearOrbitOpacity: shared.uRearOrbitOpacity,
    }),
    [shared],
  );

  const orbitUniforms = useMemo(
    () => ({
      uTrajectoryColor: colorUniform(HOLO_CYAN),
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uTrajectoryOpacity: shared.uTrajectoryOpacity,
    }),
    [shared],
  );

  const disposeTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (disposeTimerRef.current !== null) {
      window.clearTimeout(disposeTimerRef.current);
      disposeTimerRef.current = null;
    }
    return () => {
      disposeTimerRef.current = window.setTimeout(() => {
        glyphGeo.dispose();
        orbitGeo.dispose();
        disposeTimerRef.current = null;
      }, 0);
    };
  }, [glyphGeo, orbitGeo]);

  useEffect(() => {
    if (!enabled) {
      return () => {};
    }
    const dom = gl.domElement;
    let downX = 0;
    let downY = 0;
    let downAt = 0;
    let downPointerType = "mouse";

    const handleDown = (event: PointerEvent): void => {
      if (event.button !== 0) {
        return;
      }
      downX = event.clientX;
      downY = event.clientY;
      downAt = performance.now();
      downPointerType = event.pointerType;
    };

    const handleUp = (event: PointerEvent): void => {
      if (event.button !== 0) {
        return;
      }
      const movePx = Math.hypot(event.clientX - downX, event.clientY - downY);
      if (movePx > TAP_MAX_MOVE_PX || performance.now() - downAt > TAP_MAX_DURATION_MS) {
        return;
      }
      const spin = spinRef.current;
      if (spin === null || !isPerspectiveCamera(camera)) {
        return;
      }
      const rect = dom.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const ndcX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
      const hitId = pickSatelliteFromNdc({
        ndcX,
        ndcY,
        camera,
        spinMatrixWorld: spin.matrixWorld,
        viewportHeightCss: rect.height,
        store,
        thresholdPx: downPointerType === "touch" ? 24 : 15,
      });
      if (hitId !== null) {
        onSelectSatellite(hitId);
      }
    };

    dom.addEventListener("pointerdown", handleDown);
    dom.addEventListener("pointerup", handleUp);
    return () => {
      dom.removeEventListener("pointerdown", handleDown);
      dom.removeEventListener("pointerup", handleUp);
    };
  }, [enabled, gl, camera, spinRef, store, onSelectSatellite]);

  useFrame(() => {
    if (!enabled) {
      return;
    }
    const mesh = meshRef.current;
    if (mesh === null) {
      return;
    }
    const nowMs = Date.now();
    store.stepFrame(nowMs);
    const count = store.count;
    mesh.count = count;

    const spin = spinRef.current;
    scratchCamLocal.copy(camera.position);
    if (spin !== null) {
      spin.updateWorldMatrix(true, false);
      scratchInvSpin.copy(spin.matrixWorld).invert();
      scratchCamLocal.applyMatrix4(scratchInvSpin);
    }
    const camX = scratchCamLocal.x;
    const camY = scratchCamLocal.y;
    const camZ = scratchCamLocal.z;
    const selectedIndex = selectedId === null ? -1 : store.getIndexById(selectedId);
    const matArr = mesh.instanceMatrix.array;
    const selArr = selectedAttr.array;
    const regimeArr = regimeAttr.array;

    for (let i = 0; i < count; i += 1) {
      const px = store.posX[i] ?? 0;
      const py = store.posY[i] ?? 0;
      const pz = store.posZ[i] ?? 0;
      const distToCam = Math.hypot(px - camX, py - camY, pz - camZ);
      scratchUp.set(px, py, pz).normalize();
      // Align forward axis (+Y) along true orbital velocity tangent; solar wings span perpendicular.
      scratchFwd.set(store.velX[i] ?? 0, store.velY[i] ?? 1, store.velZ[i] ?? 0);
      if (scratchFwd.lengthSq() < 1e-6) {
        const fallbackAxis = Math.abs(scratchUp.y) < 0.92 ? scratchWorldUp : scratchAltUp;
        scratchRight.crossVectors(fallbackAxis, scratchUp).normalize();
      } else {
        scratchRight.crossVectors(scratchFwd, scratchUp);
        if (scratchRight.lengthSq() < 1e-6) {
          scratchRight.crossVectors(scratchAltUp, scratchUp);
        }
        scratchRight.normalize();
      }
      scratchFwd.crossVectors(scratchUp, scratchRight).normalize();

      const isSel = i === selectedIndex;
      const scale = computeSatelliteInstanceScale(distToCam, isSel, markerScale);
      const o = i * 16;

      matArr[o] = scratchRight.x * scale;
      matArr[o + 1] = scratchRight.y * scale;
      matArr[o + 2] = scratchRight.z * scale;
      matArr[o + 3] = 0;

      matArr[o + 4] = scratchFwd.x * scale;
      matArr[o + 5] = scratchFwd.y * scale;
      matArr[o + 6] = scratchFwd.z * scale;
      matArr[o + 7] = 0;

      matArr[o + 8] = scratchUp.x * scale;
      matArr[o + 9] = scratchUp.y * scale;
      matArr[o + 10] = scratchUp.z * scale;
      matArr[o + 11] = 0;

      matArr[o + 12] = px;
      matArr[o + 13] = py;
      matArr[o + 14] = pz;
      matArr[o + 15] = 1;
      selArr[i] = isSel ? 1 : 0;
      const el = store.getElementAt(i);
      const regime = el?.orbitRegime;
      regimeArr[i] =
        regime === "MEO" ? 1 : regime === "GEO" ? 2 : regime === "HEO" ? 3 : 0;
    }

    mesh.instanceMatrix.needsUpdate = true;
    selectedAttr.needsUpdate = true;
    regimeAttr.needsUpdate = true;

    const rearMesh = rearMeshRef.current;
    if (rearMesh !== null) {
      const showRear = rearSatelliteOpacity > 0.01 && count > 0;
      rearMesh.visible = showRear;
      if (showRear) {
        rearMesh.count = count;
        rearMesh.instanceMatrix.array.set(mesh.instanceMatrix.array.subarray(0, count * 16));
        rearMesh.instanceMatrix.needsUpdate = true;
      }
    }

    const orbitObj = orbitRef.current;
    const rearOrbitObj = rearOrbitRef.current;
    if (orbitObj === null) {
      return;
    }
    if (selectedId === null || selectedIndex < 0) {
      orbitObj.visible = false;
      if (rearOrbitObj !== null) {
        rearOrbitObj.visible = false;
      }
      lastOrbitTargetRef.current = { id: null, atMs: 0, ringVertices: 0 };
      return;
    }
    const live = store.getLiveById(selectedId);
    const posAttr = orbitGeo.getAttribute("position");
    const alphaAttr = orbitGeo.getAttribute("aAlpha");
    if (live === null || !isBufferAttr(posAttr) || !isBufferAttr(alphaAttr)) {
      orbitObj.visible = false;
      return;
    }
    const posArr = posAttr.array;
    const alphaArr = alphaAttr.array;

    const shouldRebuildOrbit =
      lastOrbitTargetRef.current.id !== selectedId || nowMs - lastOrbitTargetRef.current.atMs > 4000;
    let ringCursor = lastOrbitTargetRef.current.ringVertices;
    if (shouldRebuildOrbit) {
      const pts = sampleSatelliteOrbitPoints(live.element, nowMs, 96);
      ringCursor = 0;
      for (let i = 0; i < pts.length - 1 && ringCursor + 2 <= MAX_ORBIT_VERTICES - 2; i += 1) {
        const a = pts[i];
        const b = pts[i + 1];
        if (a === undefined || b === undefined) {
          continue;
        }
        const alphaVal = 0.25 + 0.65 * (1 - Math.abs(i / Math.max(1, pts.length - 1) - 0.5) * 2);
        posArr[ringCursor * 3] = a[0];
        posArr[ringCursor * 3 + 1] = a[1];
        posArr[ringCursor * 3 + 2] = a[2];
        alphaArr[ringCursor] = alphaVal;
        ringCursor += 1;
        posArr[ringCursor * 3] = b[0];
        posArr[ringCursor * 3 + 1] = b[1];
        posArr[ringCursor * 3 + 2] = b[2];
        alphaArr[ringCursor] = alphaVal;
        ringCursor += 1;
      }
      lastOrbitTargetRef.current = { id: selectedId, atMs: nowMs, ringVertices: ringCursor };
    }

    // Update vertical nadir beam at 60 FPS so Follow mode tracks with zero lag.
    let totalCursor = ringCursor;
    const ground = latLngToLocal(live.latDeg, live.lngDeg, 1.001);
    if (totalCursor + 2 <= MAX_ORBIT_VERTICES) {
      posArr[totalCursor * 3] = live.localX;
      posArr[totalCursor * 3 + 1] = live.localY;
      posArr[totalCursor * 3 + 2] = live.localZ;
      alphaArr[totalCursor] = 0.9;
      totalCursor += 1;
      posArr[totalCursor * 3] = ground[0];
      posArr[totalCursor * 3 + 1] = ground[1];
      posArr[totalCursor * 3 + 2] = ground[2];
      alphaArr[totalCursor] = 0.18;
      totalCursor += 1;
    }

    posAttr.needsUpdate = true;
    alphaAttr.needsUpdate = true;
    orbitGeo.setDrawRange(0, totalCursor);
    orbitObj.visible = totalCursor >= 2;
    if (rearOrbitObj !== null) {
      rearOrbitObj.visible = orbitObj.visible && rearOrbitOpacity > 0.01;
    }
  });

  if (!enabled) {
    return null;
  }

  return (
    <group>
      <instancedMesh
        ref={rearMeshRef}
        args={[glyphGeo, undefined, store.maxCapacity]}
        renderOrder={0.55}
        frustumCulled={false}
        visible={rearSatelliteOpacity > 0.01}
      >
        <shaderMaterial
          vertexShader={satRearVertex}
          fragmentShader={satRearFragment}
          uniforms={rearSatUniforms}
          transparent
          depthTest
          depthWrite={false}
          side={DoubleSide}
          blending={NormalBlending}
        />
      </instancedMesh>
      <lineSegments
        ref={rearOrbitRef}
        geometry={orbitGeo}
        renderOrder={0.46}
        frustumCulled={false}
        visible={selectedId !== null && rearOrbitOpacity > 0.01}
      >
        <shaderMaterial
          vertexShader={orbitRearVertex}
          fragmentShader={orbitRearFragment}
          uniforms={rearOrbitUniforms}
          transparent
          depthTest
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </lineSegments>
      <instancedMesh
        ref={meshRef}
        args={[glyphGeo, undefined, store.maxCapacity]}
        renderOrder={5.45}
        frustumCulled={false}
      >
        <shaderMaterial
          vertexShader={satVertex}
          fragmentShader={satFragment}
          uniforms={satUniforms}
          transparent
          depthTest
          depthWrite
          side={DoubleSide}
          blending={NormalBlending}
        />
      </instancedMesh>
      <lineSegments
        ref={orbitRef}
        geometry={orbitGeo}
        renderOrder={5.55}
        frustumCulled={false}
        visible={false}
      >
        <shaderMaterial
          vertexShader={orbitVertex}
          fragmentShader={orbitFragment}
          uniforms={orbitUniforms}
          transparent
          depthTest
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </lineSegments>
    </group>
  );
}
