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
import type { FlightBufferStore } from "@/lib/flights/flight-store";
import { formatAltitude, projectAircraftPosition } from "@/lib/flights/dead-reckoning";
import { MAX_WIRE_FLIGHTS } from "@/lib/flights/normalize";
import {
  AIRCRAFT_MAX_RADIUS,
  AIRCRAFT_MIN_RADIUS,
  aircraftShellRadius,
  latLngToLocal,
} from "@/lib/geo/coordinates";
import type { GestureInput } from "@/lib/gestures/gesture-input";
import { setSelectionTarget } from "@/lib/gestures/selection";
import { pickFlightFromNdc } from "@/lib/spatial/spatial-picker";
import { colorUniform } from "./uniforms";
import type { SharedUniforms } from "./uniforms";

const DESKTOP_AIRCRAFT_CAP = 5000;
const MOBILE_AIRCRAFT_CAP = 1400;

function isPerspectiveCamera(cam: Camera): cam is PerspectiveCamera {
  return "isPerspectiveCamera" in cam && cam.isPerspectiveCamera === true;
}

function isBufferAttr(
  attr: BufferAttribute | InterleavedBufferAttribute | undefined,
): attr is BufferAttribute {
  return attr !== undefined && "isBufferAttribute" in attr && attr.isBufferAttribute === true;
}

function updateSelectedTrail(
  trailObj: ThreeLineSegments,
  trailGeo: BufferGeometry,
  store: FlightBufferStore,
  selectedIcao: string | null,
  selectedIndex: number,
  visible: number,
): void {
  const posAttr = trailGeo.getAttribute("position");
  const alphaAttr = trailGeo.getAttribute("aAlpha");
  if (
    selectedIcao === null ||
    selectedIndex < 0 ||
    selectedIndex >= visible ||
    !isBufferAttr(posAttr) ||
    !isBufferAttr(alphaAttr)
  ) {
    trailObj.visible = false;
    return;
  }
  const telemetry = store.getLiveTelemetryByIcao(selectedIcao);
  if (telemetry === null) {
    trailObj.visible = false;
    return;
  }

  const history = store.getTrail(selectedIcao);
  let cursor = 0;
  const posArr = posAttr.array;
  const alphaArr = alphaAttr.array;

  const pushSegment = (
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    alphaA: number,
    alphaB: number,
  ): void => {
    if (cursor + 2 > MAX_TRAIL_VERTICES) {
      return;
    }
    posArr[cursor * 3] = a[0];
    posArr[cursor * 3 + 1] = a[1];
    posArr[cursor * 3 + 2] = a[2];
    alphaArr[cursor] = alphaA;
    cursor += 1;
    posArr[cursor * 3] = b[0];
    posArr[cursor * 3 + 1] = b[1];
    posArr[cursor * 3 + 2] = b[2];
    alphaArr[cursor] = alphaB;
    cursor += 1;
  };

  // 1. Accumulated historical track segments
  const curPt = latLngToLocal(telemetry.liveLat, telemetry.liveLng, telemetry.liveRadius);
  const histCount = Math.min(history.length, 38);
  const startIdx = history.length - histCount;
  let prevPt: readonly [number, number, number] | null = null;
  let prevAlpha = 0.25;
  for (let h = startIdx; h < history.length; h += 1) {
    const sample = history[h];
    if (sample === undefined) {
      continue;
    }
    const r = aircraftShellRadius(sample.altitudeM);
    const pt = latLngToLocal(sample.latDeg, sample.lngDeg, r);
    const nextAlpha = 0.25 + 0.65 * ((h - startIdx + 1) / Math.max(1, histCount));
    if (prevPt !== null) {
      pushSegment(prevPt, pt, prevAlpha, nextAlpha);
    }
    prevPt = pt;
    prevAlpha = nextAlpha;
  }
  if (prevPt !== null) {
    pushSegment(prevPt, curPt, prevAlpha, 1.0);
  }

  // 2. Short projected heading vector (45s ahead)
  if (
    !telemetry.onGround &&
    telemetry.speedMps !== null &&
    telemetry.speedMps > 15 &&
    telemetry.headingDeg !== null
  ) {
    const ahead = projectAircraftPosition({
      latDeg: telemetry.liveLat,
      lngDeg: telemetry.liveLng,
      speedMps: telemetry.speedMps,
      headingDeg: telemetry.headingDeg,
      elapsedSec: 45,
      onGround: false,
    });
    const aheadPt = latLngToLocal(ahead.latDeg, ahead.lngDeg, telemetry.liveRadius);
    pushSegment(curPt, aheadPt, 0.9, 0.2);
  }

  // 3. Vertical stalk down to holographic globe surface (r = 1.001)
  const groundPt = latLngToLocal(telemetry.liveLat, telemetry.liveLng, 1.001);
  pushSegment(curPt, groundPt, 0.85, 0.2);

  posAttr.needsUpdate = true;
  alphaAttr.needsUpdate = true;
  trailGeo.setDrawRange(0, cursor);
  trailObj.visible = cursor >= 2;
}
const MOBILE_CAMERA_AIRCRAFT_CAP = 750;
const TAP_MAX_MOVE_PX = 6;
const TAP_MAX_DURATION_MS = 450;
const RETICLE_SAMPLE_MS = 66;
const HOVER_SAMPLE_MS = 50;
const MAX_TRAIL_VERTICES = 96;

export type HoveredFlight = {
  icao24: string;
  label: string;
  altitudeText: string;
  x: number;
  y: number;
};

const aircraftVertex = `
  attribute float aSelected;
  attribute float aAltNorm;
  varying vec2 vLocalPos;
  varying float vFacing;
  varying float vSelected;
  varying float vAltNorm;
  varying float vShade;
  void main() {
    vLocalPos = position.xy;
    vSelected = aSelected;
    vAltNorm = aAltNorm;
    vec4 instPos = instanceMatrix * vec4(position, 1.0);
    vec4 mvPos = modelViewMatrix * instPos;
    vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
    vec3 radialNormal = normalize(normalMatrix * normalize(instOrigin));
    vec3 facetWorld = normalize(mat3(instanceMatrix) * normal);
    vec3 facetView = normalize(normalMatrix * facetWorld);
    vec3 viewDir = normalize(-mvPos.xyz);
    vFacing = dot(radialNormal, viewDir);
    vShade = 0.56 + 0.44 * max(0.0, dot(facetView, normalize(vec3(0.35, 0.55, 0.75))));
    gl_Position = projectionMatrix * mvPos;
  }
`;

const aircraftFragment = `
  uniform vec3 uAircraftColor;
  uniform float uDetail;
  uniform float uTone;
  uniform float uTime;
  varying vec2 vLocalPos;
  varying float vFacing;
  varying float vSelected;
  varying float vAltNorm;
  varying float vShade;
  void main() {
    float reveal = smoothstep(0.45, 1.0, uDetail);
    if (reveal <= 0.01) discard;
    float baseHemi = mix(0.05, 1.0, smoothstep(-0.08, 0.22, vFacing));
    float selectedHemi = mix(0.35, 1.0, smoothstep(-0.22, 0.04, vFacing));
    float hemi = mix(baseHemi, selectedHemi, vSelected);
    float noseFactor = smoothstep(-0.2, 0.92, vLocalPos.y);
    float edgeMask = smoothstep(0.28, 0.62, abs(vLocalPos.x));
    vec3 lowCol = uAircraftColor * 0.85;
    vec3 highCol = mix(uAircraftColor, vec3(0.92, 0.99, 1.0), 0.55);
    vec3 altTint = mix(lowCol, highCol, clamp(vAltNorm, 0.0, 1.0));
    vec3 noseTint = mix(altTint, vec3(0.94, 0.99, 1.0), 0.55);
    vec3 baseCol = mix(altTint, noseTint, noseFactor * 0.55) * vShade * (1.0 - edgeMask * 0.16);
    float pulse = 0.88 + 0.12 * sin(uTime * 5.0);
    vec3 col = mix(baseCol, vec3(0.96, 1.0, 1.0) * pulse, vSelected);
    float toneScale = 0.62 + 0.38 * uTone;
    float alpha = mix(0.95, 1.0, vSelected) * hemi * reveal * toneScale;
    if (alpha <= 0.08) discard;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

const aircraftRearVertex = `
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

const aircraftRearFragment = `
  uniform vec3 uAircraftColor;
  uniform float uDetail;
  uniform float uTone;
  uniform float uRearAircraftOpacity;
  varying float vSelected;
  varying float vBehindEarth;
  void main() {
    if (uRearAircraftOpacity <= 0.01 || vBehindEarth <= 0.01) discard;
    float reveal = smoothstep(0.45, 1.0, uDetail);
    if (reveal <= 0.01) discard;
    vec3 col = mix(uAircraftColor, vec3(0.24, 0.78, 1.0), 0.38);
    col = mix(col, vec3(0.78, 0.97, 1.0), vSelected * 0.65);
    float toneScale = 0.65 + 0.35 * uTone;
    float alpha = mix(0.92, 1.0, vSelected) * vBehindEarth * clamp(uRearAircraftOpacity, 0.0, 1.0) * reveal * toneScale;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

const trailRearVertex = `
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

const trailRearFragment = `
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
    float alpha = vAlpha * reveal * 0.78 * (0.55 + 0.45 * uTone) * op * behindEarth;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

const trailVertex = `
  attribute float aAlpha;
  varying float vAlpha;
  void main() {
    vAlpha = aAlpha;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const trailFragment = `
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
    float alpha = vAlpha * reveal * 0.72 * (0.45 + 0.55 * uTone) * op;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

// Sculpted 3D volumetric aircraft (fuselage spine, dihedral wings, tailplane, vertical fin),
// pointing +Y along heading and radial +Z away from Earth. Overall length matches 1.63 units.
function buildChevronGeometry(): BufferGeometry {
  const nose = [0, 0.95, 0.04] as const;
  const spine = [0, -0.1, 0.28] as const;
  const keel = [0, -0.18, -0.1] as const;
  const tail = [0, -0.68, 0.04] as const;
  const rootL = [-0.16, 0.14, 0.06] as const;
  const rootR = [0.16, 0.14, 0.06] as const;
  const wingL = [-0.62, -0.28, 0.06] as const;
  const wingR = [0.62, -0.28, 0.06] as const;
  const htailL = [-0.28, -0.68, 0.05] as const;
  const htailR = [0.28, -0.68, 0.05] as const;
  const finBase = [0, -0.34, 0.18] as const;
  const finTip = [0, -0.68, 0.44] as const;
  const finRear = [0, -0.66, 0.06] as const;

  const vertices = new Float32Array([
    // Upper fuselage (4 facets)
    ...nose, ...rootL, ...spine,
    ...nose, ...spine, ...rootR,
    ...spine, ...rootL, ...tail,
    ...spine, ...tail, ...rootR,
    // Lower fuselage keel (4 facets)
    ...nose, ...keel, ...rootL,
    ...nose, ...rootR, ...keel,
    ...keel, ...tail, ...rootL,
    ...keel, ...rootR, ...tail,
    // Swept main wings (left & right, upper + lower thickness via dihedral)
    ...rootL, ...wingL, ...tail,
    ...rootR, ...tail, ...wingR,
    // Horizontal tailplane stabilizers
    ...spine, ...htailL, ...tail,
    ...spine, ...tail, ...htailR,
    // Vertical dorsal tail fin (both sides visible)
    ...finBase, ...finRear, ...finTip,
    ...finBase, ...finTip, ...finRear,
  ]);
  const geo = new BufferGeometry();
  geo.setAttribute("position", new BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

export const AIRCRAFT_POWER_BASE = 0.0102;
export const AIRCRAFT_POWER_EXPONENT = 0.42;
export const AIRCRAFT_ANGULAR_CAP = 0.022;
export const AIRCRAFT_WORLD_CAP = 0.024;
export const AIRCRAFT_SELECTED_MAX_ANGULAR = 0.048;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function computeAircraftHorizonFactor(facing: number, isSelected: boolean): number {
  const safeFacing = Number.isFinite(facing) ? facing : 0;
  if (!isSelected) {
    return 0.05 + 0.95 * smoothstep(-0.08, 0.22, safeFacing);
  }
  return 0.35 + 0.65 * smoothstep(-0.22, 0.04, safeFacing);
}

export function computeAircraftInstanceScale(
  distToCamera: number,
  isSelected: boolean,
  sizeMultiplier = 1.0,
): number {
  const clampedMult = Number.isFinite(sizeMultiplier)
    ? Math.max(0.5, Math.min(2.0, sizeMultiplier))
    : 1.0;
  const safeDist = Math.max(0.12, Number.isFinite(distToCamera) ? distToCamera : 0.12);
  const raw = AIRCRAFT_POWER_BASE * safeDist ** AIRCRAFT_POWER_EXPONENT;
  const angularCap = safeDist * AIRCRAFT_ANGULAR_CAP;
  const base = Math.min(raw, angularCap, AIRCRAFT_WORLD_CAP) * clampedMult;
  return isSelected ? Math.min(base * 1.45, safeDist * AIRCRAFT_SELECTED_MAX_ANGULAR) : base;
}

function buildTrailGeometry(): BufferGeometry {
  const geo = new BufferGeometry();
  const pos = new BufferAttribute(new Float32Array(MAX_TRAIL_VERTICES * 3), 3);
  pos.setUsage(DynamicDrawUsage);
  const alpha = new BufferAttribute(new Float32Array(MAX_TRAIL_VERTICES), 1);
  alpha.setUsage(DynamicDrawUsage);
  geo.setAttribute("position", pos);
  geo.setAttribute("aAlpha", alpha);
  geo.setDrawRange(0, 0);
  return geo;
}

const scratchCamLocal = new Vector3();
const scratchInvSpin = new Matrix4();

export function LiveAircraftLayer({
  enabled,
  compact,
  extras,
  shared,
  store,
  spinRef,
  gesture,
  selectedIcao,
  markerScale = 1.0,
  rearAircraftOpacity = 0.35,
  rearOrbitOpacity = 0.38,
  onSelectFlight,
  onHoverFlight,
  onReticleLabel,
}: {
  enabled: boolean;
  compact: boolean;
  extras: boolean;
  shared: SharedUniforms;
  store: FlightBufferStore;
  spinRef: RefObject<Group | null>;
  gesture: GestureInput;
  selectedIcao: string | null;
  markerScale?: number | undefined;
  rearAircraftOpacity?: number | undefined;
  rearOrbitOpacity?: number | undefined;
  onSelectFlight: (icao24: string | null) => void;
  onHoverFlight: (hovered: HoveredFlight | null) => void;
  onReticleLabel: (label: string | null) => void;
}): ReactElement | null {
  const meshRef = useRef<InstancedMesh>(null);
  const rearMeshRef = useRef<InstancedMesh>(null);
  const trailRef = useRef<ThreeLineSegments>(null);
  const rearTrailRef = useRef<ThreeLineSegments>(null);
  const reticleLastSampleRef = useRef(0);
  const lastReticleIdRef = useRef<string | null>(null);
  const lastHoveredIdRef = useRef<string | null>(null);
  const { camera, gl, size } = useThree();

  const { chevronGeo, selectedAttr, altAttr } = useMemo(() => {
    const geo = buildChevronGeometry();
    const attr = new InstancedBufferAttribute(new Float32Array(MAX_WIRE_FLIGHTS), 1);
    attr.setUsage(DynamicDrawUsage);
    const alt = new InstancedBufferAttribute(new Float32Array(MAX_WIRE_FLIGHTS), 1);
    alt.setUsage(DynamicDrawUsage);
    geo.setAttribute("aSelected", attr);
    geo.setAttribute("aAltNorm", alt);
    return { chevronGeo: geo, selectedAttr: attr, altAttr: alt };
  }, []);
  const trailGeo = useMemo(buildTrailGeometry, []);

  const aircraftUniforms = useMemo(
    () => ({
      uAircraftColor: colorUniform(HOLO_CYAN),
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uTime: shared.uTime,
    }),
    [shared],
  );

  const trailUniforms = useMemo(
    () => ({
      uTrajectoryColor: colorUniform(HOLO_CYAN),
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uTrajectoryOpacity: shared.uTrajectoryOpacity,
    }),
    [shared],
  );

  const rearAircraftUniforms = useMemo(
    () => ({
      uAircraftColor: colorUniform(HOLO_CYAN),
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uRearAircraftOpacity: shared.uRearAircraftOpacity,
    }),
    [shared],
  );

  const rearTrailUniforms = useMemo(
    () => ({
      uTrajectoryColor: colorUniform(HOLO_CYAN),
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uTrajectoryOpacity: shared.uTrajectoryOpacity,
      uRearOrbitOpacity: shared.uRearOrbitOpacity,
    }),
    [shared],
  );

  // Defer disposal briefly so React StrictMode dev double-mount cancels it cleanly.
  const disposeTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (disposeTimerRef.current !== null) {
      window.clearTimeout(disposeTimerRef.current);
      disposeTimerRef.current = null;
    }
    return () => {
      disposeTimerRef.current = window.setTimeout(() => {
        chevronGeo.dispose();
        trailGeo.dispose();
        disposeTimerRef.current = null;
      }, 0);
    };
  }, [chevronGeo, trailGeo]);

  // Tap/click selection + desktop mouse hover feedback using analytical O(1) spatial hash.
  useEffect(() => {
    if (!enabled) {
      return () => {};
    }
    const dom = gl.domElement;
    const prevCursor = dom.style.cursor;
    let downX = 0;
    let downY = 0;
    let downAt = 0;
    let downPointerType = "mouse";
    let lastHoverAt = 0;

    const clearHover = (): void => {
      if (lastHoveredIdRef.current !== null) {
        lastHoveredIdRef.current = null;
        onHoverFlight(null);
      }
      if (dom.style.cursor === "pointer") {
        dom.style.cursor = prevCursor;
      }
    };

    const handlePointerDown = (event: PointerEvent): void => {
      if (event.button !== 0) {
        return;
      }
      downX = event.clientX;
      downY = event.clientY;
      downAt = performance.now();
      downPointerType = event.pointerType;
      clearHover();
    };

    const handlePointerMove = (event: PointerEvent): void => {
      if (event.pointerType !== "mouse" || event.buttons !== 0) {
        return;
      }
      const now = performance.now();
      if (now - lastHoverAt < HOVER_SAMPLE_MS) {
        return;
      }
      lastHoverAt = now;
      const spin = spinRef.current;
      if (spin === null || !isPerspectiveCamera(camera) || store.visibleCount <= 0) {
        clearHover();
        return;
      }
      const rect = dom.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        clearHover();
        return;
      }
      const ndcX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
      const hit = pickFlightFromNdc({
        ndcX,
        ndcY,
        camera,
        spinMatrixWorld: spin.matrixWorld,
        viewportHeightCss: rect.height,
        store,
        thresholdPx: 14,
      });
      if (hit === null) {
        clearHover();
        return;
      }
      dom.style.cursor = "pointer";
      const id = hit.icao24;
      const label = hit.flight.callsign.length > 0 ? hit.flight.callsign : id.toUpperCase();
      lastHoveredIdRef.current = id;
      onHoverFlight({
        icao24: id,
        label,
        altitudeText: formatAltitude(hit.flight.altitudeM, hit.flight.onGround),
        x: event.clientX,
        y: event.clientY,
      });
    };

    const handlePointerLeave = (): void => {
      clearHover();
    };

    const handlePointerUp = (event: PointerEvent): void => {
      if (event.button !== 0) {
        return;
      }
      const movePx = Math.hypot(event.clientX - downX, event.clientY - downY);
      const elapsed = performance.now() - downAt;
      if (movePx > TAP_MAX_MOVE_PX || elapsed > TAP_MAX_DURATION_MS) {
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
      const hit = pickFlightFromNdc({
        ndcX,
        ndcY,
        camera,
        spinMatrixWorld: spin.matrixWorld,
        viewportHeightCss: rect.height,
        store,
        thresholdPx: downPointerType === "touch" ? 24 : 12,
      });
      if (hit === null) {
        if (selectedIcao !== null) {
          onSelectFlight(null);
        }
        return;
      }
      onSelectFlight(hit.icao24);
    };

    dom.addEventListener("pointerdown", handlePointerDown);
    dom.addEventListener("pointermove", handlePointerMove);
    dom.addEventListener("pointerleave", handlePointerLeave);
    dom.addEventListener("pointerup", handlePointerUp);
    return () => {
      dom.removeEventListener("pointerdown", handlePointerDown);
      dom.removeEventListener("pointermove", handlePointerMove);
      dom.removeEventListener("pointerleave", handlePointerLeave);
      dom.removeEventListener("pointerup", handlePointerUp);
      clearHover();
    };
  }, [enabled, gl, camera, spinRef, store, onSelectFlight, onHoverFlight, selectedIcao]);

  // Clear hand-gesture target and hover state on disable/unmount.
  useEffect(() => {
    if (!enabled) {
      setSelectionTarget(null);
      if (lastReticleIdRef.current !== null) {
        lastReticleIdRef.current = null;
        onReticleLabel(null);
      }
      if (lastHoveredIdRef.current !== null) {
        lastHoveredIdRef.current = null;
        onHoverFlight(null);
      }
    }
    return () => {
      setSelectionTarget(null);
    };
  }, [enabled, onReticleLabel, onHoverFlight]);

  useFrame(() => {
    if (!enabled) {
      return;
    }
    const mesh = meshRef.current;
    if (mesh === null) {
      return;
    }

    const cap = compact
      ? gesture.enabled || !extras
        ? MOBILE_CAMERA_AIRCRAFT_CAP
        : MOBILE_AIRCRAFT_CAP
      : extras
        ? DESKTOP_AIRCRAFT_CAP
        : MOBILE_AIRCRAFT_CAP;

    const nowMs = Date.now();
    store.stepFrame(nowMs, cap);
    const visible = store.visibleCount;
    mesh.count = visible;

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
    const selectedIndex = selectedIcao === null ? -1 : store.getIndexByIcao(selectedIcao);

    const matrixArray = mesh.instanceMatrix.array;
    const selectedArray = selectedAttr.array;
    const altArray = altAttr.array;
    const altSpan = AIRCRAFT_MAX_RADIUS - AIRCRAFT_MIN_RADIUS;

    for (let i = 0; i < visible; i += 1) {
      const px = store.posX[i] ?? 0;
      const py = store.posY[i] ?? 0;
      const pz = store.posZ[i] ?? 0;
      const distToCam = Math.hypot(px - camX, py - camY, pz - camZ);
      const isSelected = i === selectedIndex;
      const scale = computeAircraftInstanceScale(distToCam, isSelected, markerScale);
      const baseOffset = i * 16;

      const rx = (store.rightX[i] ?? 1) * scale;
      const ry = (store.rightY[i] ?? 0) * scale;
      const rz = (store.rightZ[i] ?? 0) * scale;

      const bfx = store.fwdX[i] ?? 0;
      const bfy = store.fwdY[i] ?? 1;
      const bfz = store.fwdZ[i] ?? 0;
      const bux = store.upX[i] ?? 0;
      const buy = store.upY[i] ?? 0;
      const buz = store.upZ[i] ?? 1;

      const pitch = store.livePitchRad[i] ?? 0;
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);

      const fx = (bfx * cosP + bux * sinP) * scale;
      const fy = (bfy * cosP + buy * sinP) * scale;
      const fz = (bfz * cosP + buz * sinP) * scale;

      const ux = (bux * cosP - bfx * sinP) * scale;
      const uy = (buy * cosP - bfy * sinP) * scale;
      const uz = (buz * cosP - bfz * sinP) * scale;

      matrixArray[baseOffset] = rx;
      matrixArray[baseOffset + 1] = ry;
      matrixArray[baseOffset + 2] = rz;
      matrixArray[baseOffset + 3] = 0;

      matrixArray[baseOffset + 4] = fx;
      matrixArray[baseOffset + 5] = fy;
      matrixArray[baseOffset + 6] = fz;
      matrixArray[baseOffset + 7] = 0;

      matrixArray[baseOffset + 8] = ux;
      matrixArray[baseOffset + 9] = uy;
      matrixArray[baseOffset + 10] = uz;
      matrixArray[baseOffset + 11] = 0;

      matrixArray[baseOffset + 12] = px;
      matrixArray[baseOffset + 13] = py;
      matrixArray[baseOffset + 14] = pz;
      matrixArray[baseOffset + 15] = 1;

      selectedArray[i] = isSelected ? 1 : 0;
      const radius = store.liveRadius[i] ?? AIRCRAFT_MIN_RADIUS;
      altArray[i] = Math.max(0, Math.min(1, (radius - AIRCRAFT_MIN_RADIUS) / altSpan));
    }

    mesh.instanceMatrix.needsUpdate = true;
    selectedAttr.needsUpdate = true;
    altAttr.needsUpdate = true;

    // Update selected flight trail + vertical ground-drop stalk (1 draw call total).
    const trailObj = trailRef.current;
    if (trailObj !== null) {
      updateSelectedTrail(trailObj, trailGeo, store, selectedIcao, selectedIndex, visible);
    }

    // Sync rear holographic pass by copying only active matrices (avoids WebGL2 VAO attribute aliasing).
    const rearMesh = rearMeshRef.current;
    if (rearMesh !== null) {
      const showRear = rearAircraftOpacity > 0.01 && visible > 0;
      rearMesh.visible = showRear;
      if (showRear) {
        rearMesh.count = visible;
        rearMesh.instanceMatrix.array.set(mesh.instanceMatrix.array.subarray(0, visible * 16));
        rearMesh.instanceMatrix.needsUpdate = true;
      }
    }
    const rearTrail = rearTrailRef.current;
    if (rearTrail !== null && trailObj !== null) {
      rearTrail.visible = trailObj.visible && rearOrbitOpacity > 0.01;
    }

    // Hand-tracking center reticle targeting at 15 Hz (wired to existing doublePinch hook).
    const nowPerf = performance.now();
    if (gesture.enabled && nowPerf - reticleLastSampleRef.current >= RETICLE_SAMPLE_MS) {
      reticleLastSampleRef.current = nowPerf;
      if (spin !== null && isPerspectiveCamera(camera) && visible > 0) {
        const hit = pickFlightFromNdc({
          ndcX: 0,
          ndcY: 0,
          camera,
          spinMatrixWorld: spin.matrixWorld,
          viewportHeightCss: size.height,
          store,
          thresholdPx: 36,
        });
        if (hit !== null) {
          const hitId = hit.icao24;
          const label = hit.flight.callsign.length > 0 ? hit.flight.callsign : hitId.toUpperCase();
          setSelectionTarget({
            id: hitId,
            select: () => {
              onSelectFlight(hitId);
            },
          });
          if (lastReticleIdRef.current !== hitId) {
            lastReticleIdRef.current = hitId;
            onReticleLabel(label);
          }
        } else if (lastReticleIdRef.current !== null) {
          lastReticleIdRef.current = null;
          setSelectionTarget(null);
          onReticleLabel(null);
        }
      }
    } else if (!gesture.enabled && lastReticleIdRef.current !== null) {
      lastReticleIdRef.current = null;
      setSelectionTarget(null);
      onReticleLabel(null);
    }
  });

  if (!enabled) {
    return null;
  }

  return (
    <group>
      <instancedMesh
        ref={rearMeshRef}
        args={[chevronGeo, undefined, MAX_WIRE_FLIGHTS]}
        renderOrder={0.5}
        frustumCulled={false}
        visible={rearAircraftOpacity > 0.01}
      >
        <shaderMaterial
          vertexShader={aircraftRearVertex}
          fragmentShader={aircraftRearFragment}
          uniforms={rearAircraftUniforms}
          transparent
          depthTest
          depthWrite={false}
          side={DoubleSide}
          blending={NormalBlending}
        />
      </instancedMesh>
      <lineSegments
        ref={rearTrailRef}
        geometry={trailGeo}
        renderOrder={0.47}
        frustumCulled={false}
        visible={selectedIcao !== null && rearOrbitOpacity > 0.01}
      >
        <shaderMaterial
          vertexShader={trailRearVertex}
          fragmentShader={trailRearFragment}
          uniforms={rearTrailUniforms}
          transparent
          depthTest
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </lineSegments>
      <instancedMesh
        ref={meshRef}
        args={[chevronGeo, undefined, MAX_WIRE_FLIGHTS]}
        renderOrder={5.4}
        frustumCulled={false}
      >
        <shaderMaterial
          vertexShader={aircraftVertex}
          fragmentShader={aircraftFragment}
          uniforms={aircraftUniforms}
          transparent
          depthTest
          depthWrite
          side={DoubleSide}
          blending={NormalBlending}
        />
      </instancedMesh>
      <lineSegments
        ref={trailRef}
        geometry={trailGeo}
        renderOrder={5.56}
        frustumCulled={false}
        visible={false}
      >
        <shaderMaterial
          vertexShader={trailVertex}
          fragmentShader={trailFragment}
          uniforms={trailUniforms}
          transparent
          depthTest
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </lineSegments>
    </group>
  );
}
