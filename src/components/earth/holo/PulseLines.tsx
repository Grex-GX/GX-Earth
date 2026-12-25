import { useEffect, useMemo } from "react";
import type { ReactElement } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry, Vector3 } from "three";

import { CITY_ROUTES } from "@/lib/city-connections";
import { HOLO_BLUE, HOLO_CYAN } from "@/lib/earth-config";
import { latLngToVector } from "@/lib/land-sampling";
import { endpointFragment, endpointVertex, pulseLineFragment, pulseLineVertex } from "./shaders";
import { colorUniform } from "./uniforms";
import type { SharedUniforms } from "./uniforms";

function toVec(lat: number, lng: number, r: number): Vector3 {
  const [x, y, z] = latLngToVector((lat * Math.PI) / 180, (lng * Math.PI) / 180);
  return new Vector3(x, y, z).multiplyScalar(r);
}

function slerpUnit(a: Vector3, b: Vector3, t: number): Vector3 {
  const dot = Math.min(1, Math.max(-1, a.dot(b)));
  const omega = Math.acos(dot);
  if (omega < 1e-4) {
    return a.clone().lerp(b, t).normalize();
  }
  const sinOmega = Math.sin(omega);
  const scaleA = Math.sin((1 - t) * omega) / sinOmega;
  const scaleB = Math.sin(t * omega) / sinOmega;
  return new Vector3(
    a.x * scaleA + b.x * scaleB,
    a.y * scaleA + b.y * scaleB,
    a.z * scaleA + b.z * scaleB,
  );
}

function addSegments(
  pts: Array<number>,
  ts: Array<number>,
  offsets: Array<number>,
  weights: Array<number>,
  path: Array<Vector3>,
  offset: number,
  weight: number,
): void {
  for (let i = 0; i < path.length - 1; i += 1) {
    const a = path[i];
    const b = path[i + 1];
    if (a === undefined || b === undefined) {
      continue;
    }
    pts.push(a.x, a.y, a.z, b.x, b.y, b.z);
    ts.push(i / (path.length - 1), (i + 1) / (path.length - 1));
    offsets.push(offset, offset);
    weights.push(weight, weight);
  }
}

function finish(
  pts: Array<number>,
  ts: Array<number>,
  offsets: Array<number>,
  weights: Array<number>,
): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pts), 3));
  g.setAttribute("aT", new BufferAttribute(new Float32Array(ts), 1));
  g.setAttribute("aOffset", new BufferAttribute(new Float32Array(offsets), 1));
  g.setAttribute("aArcWeight", new BufferAttribute(new Float32Array(weights), 1));
  return g;
}

function buildConnections(compact: boolean): BufferGeometry {
  const pts: Array<number> = [];
  const ts: Array<number> = [];
  const offsets: Array<number> = [];
  const weights: Array<number> = [];
  CITY_ROUTES.forEach((route, index) => {
    const a = toVec(route.fromLat, route.fromLng, 1);
    const b = toVec(route.toLat, route.toLng, 1);
    const chord = a.distanceTo(b);
    const intercontinental = chord > 0.72;
    const steps = compact ? (intercontinental ? 32 : 20) : intercontinental ? 56 : 32;
    const lift = 0.025 + chord * 0.14;
    const offset = (index * 0.37) % 1;
    const weight = intercontinental ? 1.0 : 0.62;
    const path: Array<Vector3> = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const p = slerpUnit(a, b, t);
      path.push(p.multiplyScalar(1.004 + Math.sin(t * Math.PI) * lift));
    }
    addSegments(pts, ts, offsets, weights, path, offset, weight);
  });
  return finish(pts, ts, offsets, weights);
}

function buildEndpoints(): BufferGeometry {
  const cities = new Set<string>();
  const positions: Array<number> = [];
  for (const route of CITY_ROUTES) {
    for (const [lat, lng] of [
      [route.fromLat, route.fromLng],
      [route.toLat, route.toLng],
    ]) {
      if (lat === undefined || lng === undefined) {
        continue;
      }
      const key = `${lat},${lng}`;
      if (cities.has(key)) {
        continue;
      }
      cities.add(key);
      const point = toVec(lat, lng, 1.006);
      positions.push(point.x, point.y, point.z);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(positions), 3));
  return geometry;
}

function buildOrbits(): BufferGeometry {
  const pts: Array<number> = [];
  const ts: Array<number> = [];
  const offsets: Array<number> = [];
  const weights: Array<number> = [];
  const orbits: Array<[number, number, number, number]> = [
    [1.28, 0.35, 0.2, 0],
    [1.42, -0.5, 1.1, 0.4],
    [1.6, 1.15, -0.4, 1.4],
    [1.85, 0.15, 2.2, 2.6],
  ];
  orbits.forEach(([r, rx, ry, phase], index) => {
    const path: Array<Vector3> = [];
    for (let i = 0; i <= 160; i += 1) {
      const ang = (i / 160) * Math.PI * 2 + phase;
      const v = new Vector3(Math.cos(ang) * r, 0, Math.sin(ang) * r * 0.97);
      v.applyAxisAngle(new Vector3(1, 0, 0), rx).applyAxisAngle(new Vector3(0, 1, 0), ry);
      path.push(v);
    }
    addSegments(pts, ts, offsets, weights, path, (index * 0.25) % 1, 0.8);
  });
  return finish(pts, ts, offsets, weights);
}

export function PulseLines({
  kind,
  shared,
  compact = false,
}: {
  kind: "connections" | "orbits";
  shared: SharedUniforms;
  compact?: boolean;
}): ReactElement {
  const geometry = useMemo(
    () => (kind === "connections" ? buildConnections(compact) : buildOrbits()),
    [kind, compact],
  );
  const coreUniforms = useMemo(
    () => ({
      uTime: shared.uTime,
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uSpeed: { value: kind === "connections" ? 0.22 : 0.08 },
      uColor: colorUniform(kind === "connections" ? HOLO_CYAN : HOLO_BLUE),
      uHighlight: colorUniform("#c8f4ff"),
      uGlow: { value: 1.0 },
    }),
    [shared, kind],
  );
  const haloUniforms = useMemo(
    () => ({
      uTime: shared.uTime,
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uSpeed: { value: kind === "connections" ? 0.22 : 0.08 },
      uColor: colorUniform(HOLO_BLUE),
      uHighlight: colorUniform(HOLO_CYAN),
      uGlow: { value: 0.34 },
    }),
    [shared, kind],
  );
  useEffect(
    () => () => {
      geometry.dispose();
    },
    [geometry],
  );
  const endpoints = useMemo(buildEndpoints, []);
  const endpointUniforms = useMemo(
    () => ({
      uColor: colorUniform(HOLO_CYAN),
      uDetail: shared.uDetail,
      uScale: shared.uScale,
    }),
    [shared],
  );
  useEffect(
    () => () => {
      endpoints.dispose();
    },
    [endpoints],
  );
  return (
    <group>
      <lineSegments geometry={geometry} renderOrder={5} frustumCulled={false}>
        <shaderMaterial
          vertexShader={pulseLineVertex}
          fragmentShader={pulseLineFragment}
          uniforms={coreUniforms}
          transparent
          depthWrite={false}
          depthTest={false}
          blending={AdditiveBlending}
        />
      </lineSegments>
      {compact ? null : (
        <lineSegments geometry={geometry} renderOrder={5} frustumCulled={false} scale={1.0012}>
          <shaderMaterial
            vertexShader={pulseLineVertex}
            fragmentShader={pulseLineFragment}
            uniforms={haloUniforms}
            transparent
            depthWrite={false}
            depthTest={false}
            blending={AdditiveBlending}
          />
        </lineSegments>
      )}
      {kind === "connections" ? (
        <points geometry={endpoints} renderOrder={5}>
          <shaderMaterial
            vertexShader={endpointVertex}
            fragmentShader={endpointFragment}
            uniforms={endpointUniforms}
            blending={AdditiveBlending}
            transparent
            depthWrite={false}
          />
        </points>
      ) : null}
    </group>
  );
}
