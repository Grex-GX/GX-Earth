import { useEffect, useMemo } from "react";
import type { ReactElement } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry, Vector3 } from "three";

import { latLngToVector } from "@/lib/land-sampling";
import { pulseLineFragment, pulseLineVertex } from "./shaders";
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
      uColor: colorUniform(kind === "connections" ? "#7fe6ff" : "#2f9bff"),
    }),
    [shared, kind],
  );
  useEffect(
    () => () => {
      geometry.dispose();
    },
    [geometry],
  );
  return (
    <lineSegments geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        vertexShader={pulseLineVertex}
        fragmentShader={pulseLineFragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
      />
    </lineSegments>
  );
}
