import { useEffect, useMemo } from "react";
import type { ReactElement } from "react";
import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry } from "three";

import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import { HOLO_BLUE, HOLO_CYAN, HOLOGRAPHIC_SATELLITE_COUNT } from "@/lib/earth-config";
import {
  orbitFragment,
  orbitVertex,
  satelliteFragment,
  satelliteVertex,
  tickFragment,
} from "./shaders";
import { colorUniform } from "./uniforms";
import type { SharedUniforms } from "./uniforms";

type Orbit = {
  a: number;
  b: number;
  rot: [number, number, number];
  speed: number;
  sats: number;
  color: string;
};

// Elliptical monitoring orbits (exploration only; fade in with uDetail).
const ORBITS: Array<Orbit> = [
  { a: 1.18, b: 1.09, rot: [1.15, 0.2, 0.4], speed: 0.015, sats: 1, color: HOLO_CYAN },
  { a: 1.32, b: 1.15, rot: [1.6, -0.5, -0.3], speed: 0.011, sats: 1, color: HOLO_BLUE },
  { a: 1.45, b: 1.22, rot: [0.5, 0.9, 0.2], speed: 0.008, sats: 1, color: HOLO_CYAN },
];

function ellipse(a: number, b: number): BufferGeometry {
  const n = 256;
  const pos = new Float32Array((n + 1) * 3);
  const t = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const ang = (i / n) * Math.PI * 2;
    pos[i * 3] = Math.cos(ang) * a;
    pos[i * 3 + 2] = Math.sin(ang) * b;
    t[i] = i / n;
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("aT", new BufferAttribute(t, 1));
  return g;
}

// A generated abstract sensor module: compact core and two thin solar-panel wings.
function satellites(): BufferGeometry {
  const core = new BoxGeometry(0.65, 0.6, 0.65);
  const left = new BoxGeometry(1.4, 0.08, 0.65);
  const right = new BoxGeometry(1.4, 0.08, 0.65);
  left.translate(-1.05, 0, 0);
  right.translate(1.05, 0, 0);
  const merged = mergeGeometries([core, left, right]);
  core.dispose();
  left.dispose();
  right.dispose();
  const g = merged ?? new BufferGeometry();
  const count = g.getAttribute("position")?.count ?? 0;
  g.setAttribute("aPhase", new BufferAttribute(new Float32Array(count).fill(0.17), 1));
  return g;
}

function ticks(radius: number): BufferGeometry {
  const n = 180;
  const pos: Array<number> = [];
  const t: Array<number> = [];
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2;
    const len = i % 15 === 0 ? 0.06 : i % 5 === 0 ? 0.03 : 0.014;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    pos.push(c * radius, s * radius, 0, c * (radius + len), s * (radius + len), 0);
    t.push(i / n, i / n);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute("aT", new BufferAttribute(new Float32Array(t), 1));
  return g;
}

function OrbitPath({ orbit, shared }: { orbit: Orbit; shared: SharedUniforms }): ReactElement {
  const line = useMemo(() => ellipse(orbit.a, orbit.b), [orbit]);
  const sats = useMemo(() => satellites(), [orbit]);
  const lineUniforms = useMemo(
    () => ({
      uTime: shared.uTime,
      uDetail: shared.uDetail,
      uSpeed: { value: orbit.speed },
      uBase: { value: 0.045 },
      uColor: colorUniform(orbit.color),
    }),
    [shared, orbit],
  );
  const satUniforms = useMemo(
    () => ({
      uTime: shared.uTime,
      uDetail: shared.uDetail,
      uScale: shared.uScale,
      uSpeed: { value: orbit.speed },
      uAxes: { value: [orbit.a, orbit.b] },
      uColor: colorUniform(HOLO_CYAN),
    }),
    [shared, orbit],
  );
  useEffect(
    () => () => {
      line.dispose();
      sats.dispose();
    },
    [line, sats],
  );
  return (
    <group rotation={orbit.rot} renderOrder={5}>
      <lineLoop geometry={line}>
        <shaderMaterial
          vertexShader={orbitVertex}
          fragmentShader={orbitFragment}
          uniforms={lineUniforms}
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </lineLoop>
      <mesh geometry={sats} frustumCulled={false}>
        <shaderMaterial
          vertexShader={satelliteVertex}
          fragmentShader={satelliteFragment}
          uniforms={satUniforms}
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </mesh>
    </group>
  );
}

export function OrbitalSystem({ shared }: { shared: SharedUniforms }): ReactElement {
  const tickGeo = useMemo(() => ticks(1.24), []);
  const tickUniforms = useMemo(
    () => ({ uTime: shared.uTime, uDetail: shared.uDetail, uColor: colorUniform(HOLO_CYAN) }),
    [shared],
  );
  useEffect(
    () => () => {
      tickGeo.dispose();
    },
    [tickGeo],
  );
  return (
    <group>
      {ORBITS.slice(0, HOLOGRAPHIC_SATELLITE_COUNT).map((o) => (
        <OrbitPath key={`${o.a}-${o.b}`} orbit={o} shared={shared} />
      ))}
      <lineSegments geometry={tickGeo}>
        <shaderMaterial
          vertexShader={orbitVertex}
          fragmentShader={tickFragment}
          uniforms={tickUniforms}
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </lineSegments>
    </group>
  );
}
