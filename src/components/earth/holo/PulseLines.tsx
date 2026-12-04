import { useEffect, useMemo } from "react";
import type { ReactElement } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry, Vector3 } from "three";

import { latLngToVector } from "@/lib/land-sampling";
import { HOLO_BLUE, HOLO_CYAN } from "@/lib/earth-config";
import { endpointFragment, endpointVertex, pulseLineFragment, pulseLineVertex } from "./shaders";
import { colorUniform } from "./uniforms";
import type { SharedUniforms } from "./uniforms";

// Lat/lng pairs (degrees) for the decorative "connections" between cities.
const ROUTES: Array<[number, number, number, number]> = [
  [51.5, -0.1, 30.0, 31.2],
  [30.0, 31.2, -1.3, 36.8],
  [48.9, 2.4, 6.5, 3.4],
  [-33.9, 18.4, -1.3, 36.8],
  [40.4, -3.7, 33.6, -7.6],
  [55.8, 37.6, 25.2, 55.3],
  [25.2, 55.3, 19.1, 72.9],
  [6.5, 3.4, -4.3, 15.3],
];

function toVec(lat: number, lng: number, r: number): Vector3 {
  const [x, y, z] = latLngToVector((lat * Math.PI) / 180, (lng * Math.PI) / 180);
  return new Vector3(x, y, z).multiplyScalar(r);
}

function addSegments(pts: Array<number>, ts: Array<number>, path: Array<Vector3>): void {
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    if (a === undefined || b === undefined) {
      continue;
    }
    pts.push(a.x, a.y, a.z, b.x, b.y, b.z);
    ts.push(i / (path.length - 1), (i + 1) / (path.length - 1));
  }
}

function buildConnections(): BufferGeometry {
  const pts: Array<number> = [];
  const ts: Array<number> = [];
  for (const [la, lo, lb, lob] of ROUTES) {
    const a = toVec(la, lo, 1);
    const b = toVec(lb, lob, 1);
    const path: Array<Vector3> = [];
    const lift = 0.04 + a.distanceTo(b) * 0.18;
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const p = a.clone().lerp(b, t).normalize();
      path.push(p.multiplyScalar(1.004 + Math.sin(t * Math.PI) * lift));
    }
    addSegments(pts, ts, path);
  }
  return finish(pts, ts);
}

function buildEndpoints(): BufferGeometry {
  const cities = new Set<string>();
  const positions: Array<number> = [];
  for (const [la, lo, lb, lob] of ROUTES) {
    for (const [lat, lng] of [[la, lo], [lb, lob]]) {
      if (lat === undefined || lng === undefined) { continue; }
      const key = `${lat},${lng}`;
      if (cities.has(key)) { continue; }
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
  const orbits: Array<[number, number, number, number]> = [
    [1.28, 0.35, 0.2, 0],
    [1.42, -0.5, 1.1, 0.4],
    [1.6, 1.15, -0.4, 1.4],
    [1.85, 0.15, 2.2, 2.6],
  ];
  for (const [r, rx, ry, phase] of orbits) {
    const path: Array<Vector3> = [];
    for (let i = 0; i <= 160; i++) {
      const ang = (i / 160) * Math.PI * 2 + phase;
      const v = new Vector3(Math.cos(ang) * r, 0, Math.sin(ang) * r * 0.97);
      v.applyAxisAngle(new Vector3(1, 0, 0), rx).applyAxisAngle(new Vector3(0, 1, 0), ry);
      path.push(v);
    }
    addSegments(pts, ts, path);
  }
  return finish(pts, ts);
}

function finish(pts: Array<number>, ts: Array<number>): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pts), 3));
  g.setAttribute("aT", new BufferAttribute(new Float32Array(ts), 1));
  return g;
}

export function PulseLines({
  kind,
  shared,
}: {
  kind: "connections" | "orbits";
  shared: SharedUniforms;
}): ReactElement {
  const geometry = useMemo(
    () => (kind === "connections" ? buildConnections() : buildOrbits()),
    [kind],
  );
  const uniforms = useMemo(
    () => ({
      uTime: shared.uTime,
      uDetail: shared.uDetail,
      uSpeed: { value: kind === "connections" ? 0.45 : 0.08 },
      uColor: colorUniform(kind === "connections" ? HOLO_CYAN : HOLO_BLUE),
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
  const endpointUniforms = useMemo(() => ({
    uColor: colorUniform(HOLO_CYAN), uDetail: shared.uDetail, uScale: shared.uScale,
  }), [shared]);
  useEffect(() => () => { endpoints.dispose(); }, [endpoints]);
  return (
    <group>
    <lineSegments geometry={geometry} renderOrder={5} frustumCulled={false}>
      <shaderMaterial
        vertexShader={pulseLineVertex}
        fragmentShader={pulseLineFragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        depthTest={false}
        blending={AdditiveBlending}
      />
    </lineSegments>
    {kind === "connections" ? <points geometry={endpoints} renderOrder={5}>
      <shaderMaterial vertexShader={endpointVertex} fragmentShader={endpointFragment}
        uniforms={endpointUniforms} blending={AdditiveBlending} transparent depthWrite={false} />
    </points> : null}
    </group>
  );
}
