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
  LineSegments as ThreeLineSegments,
  PerspectiveCamera,
} from "three";

import { HOLO_CYAN } from "@/lib/earth-config";
import { EARTH_OCCLUSION_RADIUS } from "@/lib/geo/coordinates";
import {
  computeRocketFlightState,
  computeRocketTangent,
  sampleLaunchTrajectory,
} from "@/lib/rockets/trajectory";
import type { RocketLaunchRecord } from "@/lib/rockets/types";
import { colorUniform } from "./uniforms";
import type { SharedUniforms } from "./uniforms";

const MAX_LAUNCHES = 100;
const ARC_SEGMENTS = 26;
const TAP_MAX_MOVE_PX = 6;
const TAP_MAX_DURATION_MS = 450;

function isPerspectiveCamera(cam: Camera): cam is PerspectiveCamera {
  return "isPerspectiveCamera" in cam && cam.isPerspectiveCamera === true;
}

// Volumetric 3D low-poly rocket: 4-sided tapered booster + nose cone + radial fins, nose along +Y.
function buildRocketGlyph(): BufferGeometry {
  const tip = [0, 1.35, 0] as const;
  const rTop = 0.24;
  const rBot = 0.34;
  const yMid = 0.35;
  const yBot = -0.82;
  const vertices = new Float32Array([
    // Nose cone (4 facets)
    ...tip, -rTop, yMid, rTop,   rTop, yMid, rTop,
    ...tip,  rTop, yMid, rTop,   rTop, yMid, -rTop,
    ...tip,  rTop, yMid, -rTop, -rTop, yMid, -rTop,
    ...tip, -rTop, yMid, -rTop, -rTop, yMid, rTop,
    // Body front (+Z)
    -rTop, yMid, rTop,  -rBot, yBot, rBot,   rBot, yBot, rBot,
    -rTop, yMid, rTop,   rBot, yBot, rBot,   rTop, yMid, rTop,
    // Body right (+X)
     rTop, yMid, rTop,   rBot, yBot, rBot,   rBot, yBot, -rBot,
     rTop, yMid, rTop,   rBot, yBot, -rBot,  rTop, yMid, -rTop,
    // Body back (-Z)
     rTop, yMid, -rTop,  rBot, yBot, -rBot, -rBot, yBot, -rBot,
     rTop, yMid, -rTop, -rBot, yBot, -rBot, -rTop, yMid, -rTop,
    // Body left (-X)
    -rTop, yMid, -rTop, -rBot, yBot, -rBot, -rBot, yBot, rBot,
    -rTop, yMid, -rTop, -rBot, yBot, rBot,  -rTop, yMid, rTop,
    // Fins (left, right, dorsal)
    -rBot, -0.32, 0,  -0.78, -0.96, 0,  -0.18, -0.82, 0,
     rBot, -0.32, 0,   0.18, -0.82, 0,   0.78, -0.96, 0,
     0, -0.32, rBot,   0, -0.96, 0.78,   0, -0.82, 0.18,
  ]);
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

const rocketVertex = `
  attribute float aSelected;
  attribute float aActive;
  attribute float aUpcoming;
  varying float vSelected;
  varying float vActive;
  varying float vUpcoming;
  varying float vShade;
  void main() {
    vSelected = aSelected;
    vActive = aActive;
    vUpcoming = aUpcoming;
    vec3 facetWorld = normalize(mat3(instanceMatrix) * normal);
    vec3 facetView = normalize(normalMatrix * facetWorld);
    vShade = 0.65 + 0.35 * max(0.0, dot(facetView, normalize(vec3(0.4, 0.6, 0.7))));
    vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const rocketFragment = `
  uniform vec3 uRocketColor;
  uniform float uDetail;
  uniform float uTone;
  uniform float uTime;
  varying float vSelected;
  varying float vActive;
  varying float vUpcoming;
  varying float vShade;
  void main() {
    float reveal = smoothstep(0.45, 1.0, uDetail);
    if (reveal <= 0.01) discard;
    float pulse = 0.86 + 0.14 * sin(uTime * 5.5);
    vec3 historicalCol = vec3(0.42, 0.72, 0.92);
    vec3 upcomingCol = mix(uRocketColor, vec3(0.35, 0.9, 1.0), 0.38);
    vec3 baseCol = mix(historicalCol, upcomingCol, vUpcoming);
    baseCol = mix(baseCol, uRocketColor, vActive) * vShade;
    vec3 col = mix(baseCol, vec3(1.0, 0.98, 0.92) * pulse, vSelected);
    float roleAlpha = mix(0.62, 0.92, vUpcoming);
    roleAlpha = mix(roleAlpha, 1.0, max(vActive, vSelected));
    float alpha = roleAlpha * reveal * (0.55 + 0.45 * uTone);
    if (alpha <= 0.08) discard;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

const rocketRearVertex = `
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

const rocketRearFragment = `
  uniform vec3 uRocketColor;
  uniform float uDetail;
  uniform float uTone;
  uniform float uRearAircraftOpacity;
  varying float vSelected;
  varying float vBehindEarth;
  void main() {
    if (uRearAircraftOpacity <= 0.01 || vBehindEarth <= 0.01) discard;
    float reveal = smoothstep(0.45, 1.0, uDetail);
    if (reveal <= 0.01) discard;
    vec3 col = mix(uRocketColor, vec3(0.24, 0.78, 1.0), 0.42);
    col = mix(col, vec3(0.84, 0.96, 1.0), vSelected * 0.65);
    float alpha = mix(0.9, 1.0, vSelected) * vBehindEarth * clamp(uRearAircraftOpacity, 0.0, 1.0) * reveal * (0.65 + 0.35 * uTone);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

const arcRearVertex = `
  attribute float aAlpha;
  attribute float aHighlight;
  varying float vAlpha;
  varying float vHighlight;
  varying vec3 vWorldPos;
  void main() {
    vAlpha = aAlpha;
    vHighlight = aHighlight;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const arcRearFragment = `
  uniform vec3 uTrajectoryColor;
  uniform vec3 uRocketColor;
  uniform float uDetail;
  uniform float uTone;
  uniform float uTrajectoryOpacity;
  uniform float uRearOrbitOpacity;
  varying float vAlpha;
  varying float vHighlight;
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
    vec3 baseCol = mix(uTrajectoryColor * 0.68, vec3(0.18, 0.7, 0.95), 0.38);
    vec3 col = mix(baseCol, mix(uRocketColor, vec3(0.24, 0.78, 1.0), 0.35), vHighlight);
    float op = clamp(uTrajectoryOpacity, 0.0, 2.0) * clamp(uRearOrbitOpacity, 0.0, 1.0);
    float alpha = vAlpha * reveal * mix(0.45, 0.78, vHighlight) * (0.55 + 0.45 * uTone) * op * behindEarth;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

const arcVertex = `
  attribute float aAlpha;
  attribute float aHighlight;
  varying float vAlpha;
  varying float vHighlight;
  void main() {
    vAlpha = aAlpha;
    vHighlight = aHighlight;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const arcFragment = `
  uniform vec3 uTrajectoryColor;
  uniform vec3 uRocketColor;
  uniform float uDetail;
  uniform float uTone;
  uniform float uTrajectoryOpacity;
  varying float vAlpha;
  varying float vHighlight;
  void main() {
    if (uTrajectoryOpacity <= 0.01) discard;
    float reveal = smoothstep(0.45, 1.0, uDetail);
    vec3 baseCol = mix(uTrajectoryColor * 0.65, uTrajectoryColor, vAlpha);
    vec3 col = mix(baseCol, uRocketColor, vHighlight);
    float op = clamp(uTrajectoryOpacity, 0.0, 2.0);
    float alpha = vAlpha * reveal * mix(0.42, 0.92, vHighlight) * (0.45 + 0.55 * uTone) * op;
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

export function LiveRocketsLayer({
  enabled,
  shared,
  launches,
  spinRef,
  selectedId,
  rearRocketOpacity = 0.55,
  rearOrbitOpacity = 0.65,
  onSelectLaunch,
}: {
  enabled: boolean;
  shared: SharedUniforms;
  launches: ReadonlyArray<RocketLaunchRecord>;
  spinRef: RefObject<Group | null>;
  selectedId: string | null;
  rearRocketOpacity?: number | undefined;
  rearOrbitOpacity?: number | undefined;
  onSelectLaunch: (launchId: string | null) => void;
}): ReactElement | null {
  const meshRef = useRef<InstancedMesh>(null);
  const rearMeshRef = useRef<InstancedMesh>(null);
  const arcsRef = useRef<ThreeLineSegments>(null);
  const rearArcsRef = useRef<ThreeLineSegments>(null);
  const livePosRef = useRef<Array<readonly [number, number, number]>>([]);
  const { camera, gl } = useThree();

  const { glyphGeo, selectedAttr, activeAttr, upcomingAttr } = useMemo(() => {
    const geo = buildRocketGlyph();
    const sel = new InstancedBufferAttribute(new Float32Array(MAX_LAUNCHES), 1);
    sel.setUsage(DynamicDrawUsage);
    const act = new InstancedBufferAttribute(new Float32Array(MAX_LAUNCHES), 1);
    act.setUsage(DynamicDrawUsage);
    const upc = new InstancedBufferAttribute(new Float32Array(MAX_LAUNCHES), 1);
    upc.setUsage(DynamicDrawUsage);
    geo.setAttribute("aSelected", sel);
    geo.setAttribute("aActive", act);
    geo.setAttribute("aUpcoming", upc);
    return { glyphGeo: geo, selectedAttr: sel, activeAttr: act, upcomingAttr: upc };
  }, []);

  // Draw ascent arcs only for active/simulated flights or the currently selected launch.
  const arcsGeo = useMemo(() => {
    const capped = launches.slice(0, MAX_LAUNCHES);
    const totalVerts = capped.length * ARC_SEGMENTS * 2;
    const pos = new Float32Array(Math.max(6, totalVerts * 3));
    const alpha = new Float32Array(Math.max(2, totalVerts));
    const highlight = new Float32Array(Math.max(2, totalVerts));
    let cursor = 0;

    for (let i = 0; i < capped.length; i += 1) {
      const launch = capped[i];
      if (launch === undefined) {
        continue;
      }
      const isSelected = launch.id === selectedId;
      const isFlying = launch.eventKind === "active" || launch.eventKind === "simulated";
      if (!isSelected && !isFlying) {
        continue;
      }
      const pts = sampleLaunchTrajectory(launch, ARC_SEGMENTS);
      const isHi = isSelected || isFlying ? 1 : 0;
      for (let s = 0; s < pts.length - 1; s += 1) {
        const a = pts[s];
        const b = pts[s + 1];
        if (a === undefined || b === undefined) {
          continue;
        }
        const aAlpha = 0.25 + 0.75 * (1 - s / ARC_SEGMENTS);
        const bAlpha = 0.25 + 0.75 * (1 - (s + 1) / ARC_SEGMENTS);
        pos[cursor * 3] = a[0];
        pos[cursor * 3 + 1] = a[1];
        pos[cursor * 3 + 2] = a[2];
        alpha[cursor] = aAlpha;
        highlight[cursor] = isHi;
        cursor += 1;

        pos[cursor * 3] = b[0];
        pos[cursor * 3 + 1] = b[1];
        pos[cursor * 3 + 2] = b[2];
        alpha[cursor] = bAlpha;
        highlight[cursor] = isHi;
        cursor += 1;
      }
    }

    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(pos, 3));
    geo.setAttribute("aAlpha", new BufferAttribute(alpha, 1));
    geo.setAttribute("aHighlight", new BufferAttribute(highlight, 1));
    geo.setDrawRange(0, cursor);
    return geo;
  }, [launches, selectedId]);

  const rocketUniforms = useMemo(
    () => ({
      uRocketColor: colorUniform("#fbbf24"),
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uTime: shared.uTime,
    }),
    [shared],
  );

  const rearRocketUniforms = useMemo(
    () => ({
      uRocketColor: colorUniform("#fbbf24"),
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uRearAircraftOpacity: shared.uRearAircraftOpacity,
    }),
    [shared],
  );

  const rearArcUniforms = useMemo(
    () => ({
      uTrajectoryColor: colorUniform(HOLO_CYAN),
      uRocketColor: colorUniform("#fbbf24"),
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uTrajectoryOpacity: shared.uTrajectoryOpacity,
      uRearOrbitOpacity: shared.uRearOrbitOpacity,
    }),
    [shared],
  );

  const arcUniforms = useMemo(
    () => ({
      uTrajectoryColor: colorUniform(HOLO_CYAN),
      uRocketColor: colorUniform("#fbbf24"),
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uTrajectoryOpacity: shared.uTrajectoryOpacity,
    }),
    [shared],
  );

  useEffect(() => {
    return () => {
      arcsGeo.dispose();
    };
  }, [arcsGeo]);

  const disposeTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (disposeTimerRef.current !== null) {
      window.clearTimeout(disposeTimerRef.current);
      disposeTimerRef.current = null;
    }
    return () => {
      disposeTimerRef.current = window.setTimeout(() => {
        glyphGeo.dispose();
        disposeTimerRef.current = null;
      }, 0);
    };
  }, [glyphGeo]);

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
      if (
        Math.hypot(event.clientX - downX, event.clientY - downY) > TAP_MAX_MOVE_PX ||
        performance.now() - downAt > TAP_MAX_DURATION_MS
      ) {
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

      scratchRayOrigin.setFromMatrixPosition(camera.matrixWorld);
      scratchRayDir.set(ndcX, ndcY, 0.5).unproject(camera).sub(scratchRayOrigin).normalize();
      scratchInvSpin.copy(spin.matrixWorld).invert();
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
      const disc = b * b - cEarth;
      const tEarth = disc >= 0 ? -b - Math.sqrt(disc) : null;
      const pxPerRad = rect.height / (2 * Math.tan(((camera.fov * 0.5) * Math.PI) / 180));

      let bestPx = downPointerType === "touch" ? 28 : 22;
      let bestId: string | null = null;
      const positions = livePosRef.current;
      const capped = launches.slice(0, MAX_LAUNCHES);
      for (let i = 0; i < capped.length; i += 1) {
        const launch = capped[i];
        const pt = positions[i];
        if (launch === undefined || pt === undefined) {
          continue;
        }
        const vx = pt[0] - ox;
        const vy = pt[1] - oy;
        const vz = pt[2] - oz;
        const tProj = vx * dx + vy * dy + vz * dz;
        if (tProj <= 0 || (tEarth !== null && tProj > tEarth + 0.03)) {
          continue;
        }
        const perp = Math.hypot(vy * dz - vz * dy, vz * dx - vx * dz, vx * dy - vy * dx);
        const distPx = (perp / tProj) * pxPerRad;
        if (distPx < bestPx) {
          bestPx = distPx;
          bestId = launch.id;
        }
      }
      if (bestId !== null) {
        onSelectLaunch(bestId);
      }
    };

    dom.addEventListener("pointerdown", handleDown);
    dom.addEventListener("pointerup", handleUp);
    return () => {
      dom.removeEventListener("pointerdown", handleDown);
      dom.removeEventListener("pointerup", handleUp);
    };
  }, [enabled, gl, camera, spinRef, launches, onSelectLaunch]);

  useFrame(() => {
    if (!enabled) {
      return;
    }
    const mesh = meshRef.current;
    if (mesh === null) {
      return;
    }
    const capped = launches.slice(0, MAX_LAUNCHES);
    const nowMs = Date.now();
    mesh.count = capped.length;
    const camDist = scratchCamLocal.copy(camera.position).length();
    const baseScale = Math.max(0.011, Math.min(0.028, camDist * 0.007));

    const matArr = mesh.instanceMatrix.array;
    const selArr = selectedAttr.array;
    const actArr = activeAttr.array;
    const upcArr = upcomingAttr.array;
    const nextPositions: Array<readonly [number, number, number]> = [];

    for (let i = 0; i < capped.length; i += 1) {
      const launch = capped[i];
      if (launch === undefined) {
        continue;
      }
      const flight = computeRocketFlightState(launch, nowMs);
      const pt = flight.localPosition;
      nextPositions.push(pt);

      // Orient rocket nose (+Y) along real 3D gravity-turn tangent (vertical at pad, pitching downrange).
      const tangent = flight.isInFlight ? computeRocketTangent(launch, flight.progress) : null;
      if (tangent === null) {
        scratchUp.set(pt[0], pt[1], pt[2]).normalize();
      } else {
        scratchUp.set(tangent[0], tangent[1], tangent[2]).normalize();
      }
      const refAxis = Math.abs(scratchUp.y) < 0.92 ? scratchWorldUp : scratchAltUp;
      scratchRight.crossVectors(refAxis, scratchUp).normalize();
      scratchFwd.crossVectors(scratchUp, scratchRight).normalize();

      const isSel = launch.id === selectedId;
      const isUpcoming = launch.eventKind === "upcoming";
      const scale = isSel
        ? baseScale * 1.65
        : flight.isInFlight
          ? baseScale * 1.3
          : isUpcoming
            ? baseScale * 1.15
            : baseScale * 0.85;
      const o = i * 16;

      matArr[o] = scratchRight.x * scale;
      matArr[o + 1] = scratchRight.y * scale;
      matArr[o + 2] = scratchRight.z * scale;
      matArr[o + 3] = 0;

      // Orient rocket nose (+Y) radially outward along local up.
      matArr[o + 4] = scratchUp.x * scale;
      matArr[o + 5] = scratchUp.y * scale;
      matArr[o + 6] = scratchUp.z * scale;
      matArr[o + 7] = 0;

      matArr[o + 8] = scratchFwd.x * scale;
      matArr[o + 9] = scratchFwd.y * scale;
      matArr[o + 10] = scratchFwd.z * scale;
      matArr[o + 11] = 0;

      matArr[o + 12] = pt[0];
      matArr[o + 13] = pt[1];
      matArr[o + 14] = pt[2];
      matArr[o + 15] = 1;

      selArr[i] = isSel ? 1 : 0;
      actArr[i] = flight.isInFlight ? 1 : 0;
      upcArr[i] = isUpcoming ? 1 : 0;
    }

    livePosRef.current = nextPositions;
    mesh.instanceMatrix.needsUpdate = true;
    selectedAttr.needsUpdate = true;
    activeAttr.needsUpdate = true;
    upcomingAttr.needsUpdate = true;

    const rearMesh = rearMeshRef.current;
    if (rearMesh !== null) {
      const showRear = rearRocketOpacity > 0.01 && capped.length > 0;
      rearMesh.visible = showRear;
      if (showRear) {
        rearMesh.count = capped.length;
        rearMesh.instanceMatrix.array.set(mesh.instanceMatrix.array.subarray(0, capped.length * 16));
        rearMesh.instanceMatrix.needsUpdate = true;
      }
    }
    const rearArcs = rearArcsRef.current;
    if (rearArcs !== null) {
      rearArcs.visible = rearOrbitOpacity > 0.01;
    }
  });

  if (!enabled) {
    return null;
  }

  return (
    <group>
      <instancedMesh
        ref={rearMeshRef}
        args={[glyphGeo, undefined, MAX_LAUNCHES]}
        renderOrder={0.56}
        frustumCulled={false}
        visible={rearRocketOpacity > 0.01}
      >
        <shaderMaterial
          vertexShader={rocketRearVertex}
          fragmentShader={rocketRearFragment}
          uniforms={rearRocketUniforms}
          transparent
          depthTest
          depthWrite={false}
          side={DoubleSide}
          blending={NormalBlending}
        />
      </instancedMesh>
      <lineSegments
        ref={rearArcsRef}
        geometry={arcsGeo}
        renderOrder={0.48}
        frustumCulled={false}
        visible={rearOrbitOpacity > 0.01}
      >
        <shaderMaterial
          vertexShader={arcRearVertex}
          fragmentShader={arcRearFragment}
          uniforms={rearArcUniforms}
          transparent
          depthTest
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </lineSegments>
      <instancedMesh
        ref={meshRef}
        args={[glyphGeo, undefined, MAX_LAUNCHES]}
        renderOrder={5.46}
        frustumCulled={false}
      >
        <shaderMaterial
          vertexShader={rocketVertex}
          fragmentShader={rocketFragment}
          uniforms={rocketUniforms}
          transparent
          depthTest
          depthWrite
          side={DoubleSide}
          blending={NormalBlending}
        />
      </instancedMesh>
      <lineSegments
        ref={arcsRef}
        geometry={arcsGeo}
        renderOrder={5.57}
        frustumCulled={false}
      >
        <shaderMaterial
          vertexShader={arcVertex}
          fragmentShader={arcFragment}
          uniforms={arcUniforms}
          transparent
          depthTest
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </lineSegments>
    </group>
  );
}
