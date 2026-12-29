import { useEffect, useMemo } from "react";
import type { ReactElement } from "react";
import { AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, NormalBlending } from "three";

import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import {
  HOLO_BLUE,
  HOLO_CYAN,
  HOLOGRAPHIC_SATELLITE_COUNT,
  SATELLITE_LOCAL_SCALE,
} from "@/lib/earth-config";
import {
  orbitFragment,
  orbitRearFragment,
  orbitRearVertex,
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
  phase: number;
  color: string;
};

// Three tilted elliptical monitoring orbits combining the original orbital shell
// spacing with the restored 3D sensor module geometry.
const ORBITS: Array<Orbit> = [
  { a: 1.2, b: 1.11, rot: [1.15, 0.2, 0.4], speed: 0.024, phase: 0.14, color: HOLO_CYAN },
  { a: 1.33, b: 1.19, rot: [1.6, -0.5, -0.3], speed: 0.018, phase: 0.48, color: HOLO_BLUE },
  { a: 1.46, b: 1.27, rot: [0.5, 0.9, 0.2], speed: 0.014, phase: 0.78, color: HOLO_CYAN },
];

function ellipse(a: number, b: number): BufferGeometry {
  const n = 256;
  const pos = new Float32Array((n + 1) * 3);
  const t = new Float32Array(n + 1);
  for (let i = 0; i <= n; i += 1) {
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

function tagPart(geometry: BufferGeometry, part: number): void {
  const count = geometry.getAttribute("position")?.count ?? 0;
  geometry.setAttribute("aPart", new BufferAttribute(new Float32Array(count).fill(part), 1));
}

// Restored 3D sensor module: compact core, subtle telemetry mast, and two thin solar-panel wings.
function buildSatelliteGeometry(phase: number): BufferGeometry {
  const core = new BoxGeometry(0.65, 0.6, 0.65);
  const mast = new BoxGeometry(0.16, 0.34, 0.16);
  mast.translate(0, 0.42, 0);
  const left = new BoxGeometry(1.4, 0.08, 0.65);
  const right = new BoxGeometry(1.4, 0.08, 0.65);
  left.translate(-1.05, 0, 0);
  right.translate(1.05, 0, 0);

  tagPart(core, 1);
  tagPart(mast, 1);
  tagPart(left, 0);
  tagPart(right, 0);

  const merged = mergeGeometries([core, mast, left, right]);
  core.dispose();
  mast.dispose();
  left.dispose();
  right.dispose();

  const g = merged ?? new BufferGeometry();
  const count = g.getAttribute("position")?.count ?? 0;
  g.setAttribute("aPhase", new BufferAttribute(new Float32Array(count).fill(phase), 1));
  return g;
}

function ticks(radius: number): BufferGeometry {
  const n = 180;
  const pos: Array<number> = [];
  const t: Array<number> = [];
  for (let i = 0; i < n; i += 1) {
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

function OrbitPath({
  orbit,
  shared,
  rearOrbitVisible,
}: {
  orbit: Orbit;
  shared: SharedUniforms;
  rearOrbitVisible: boolean;
}): ReactElement {
  const line = useMemo(() => ellipse(orbit.a, orbit.b), [orbit]);
  const sats = useMemo(() => buildSatelliteGeometry(orbit.phase), [orbit.phase]);
  const lineUniforms = useMemo(
    () => ({
      uTime: shared.uTime,
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uSpeed: { value: orbit.speed },
      uBase: { value: 0.085 },
      uPhase: { value: orbit.phase },
      uColor: colorUniform(orbit.color),
    }),
    [shared, orbit],
  );
  const rearLineUniforms = useMemo(
    () => ({
      uTime: shared.uTime,
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uRearOrbitOpacity: shared.uRearOrbitOpacity,
      uSpeed: { value: orbit.speed },
      uBase: { value: 0.085 },
      uPhase: { value: orbit.phase },
      uColor: colorUniform(orbit.color),
    }),
    [shared, orbit],
  );
  const satUniforms = useMemo(
    () => ({
      uTime: shared.uTime,
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uScale: shared.uScale,
      uSpeed: { value: orbit.speed },
      uSatScale: { value: SATELLITE_LOCAL_SCALE },
      uAxes: { value: [orbit.a, orbit.b] },
      uColor: colorUniform(HOLO_CYAN),
      uCoreColor: colorUniform("#d6f7ff"),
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
    <group rotation={orbit.rot}>
      <lineLoop geometry={line} renderOrder={0.45} visible={rearOrbitVisible}>
        <shaderMaterial
          vertexShader={orbitRearVertex}
          fragmentShader={orbitRearFragment}
          uniforms={rearLineUniforms}
          transparent
          depthTest
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </lineLoop>
      <lineLoop geometry={line} renderOrder={5.5}>
        <shaderMaterial
          vertexShader={orbitVertex}
          fragmentShader={orbitFragment}
          uniforms={lineUniforms}
          transparent
          depthTest
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </lineLoop>
      <mesh geometry={sats} frustumCulled={false} renderOrder={5.47}>
        <shaderMaterial
          vertexShader={satelliteVertex}
          fragmentShader={satelliteFragment}
          uniforms={satUniforms}
          transparent
          depthTest
          depthWrite
          blending={NormalBlending}
        />
      </mesh>
    </group>
  );
}

export function OrbitalSystem({
  shared,
  rearOrbitVisible = true,
}: {
  shared: SharedUniforms;
  rearOrbitVisible?: boolean | undefined;
}): ReactElement {
  const tickGeo = useMemo(() => ticks(1.24), []);
  const tickUniforms = useMemo(
    () => ({
      uTime: shared.uTime,
      uDetail: shared.uDetail,
      uColor: colorUniform(HOLO_CYAN),
    }),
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
        <OrbitPath
          key={`${o.a}-${o.b}`}
          orbit={o}
          shared={shared}
          rearOrbitVisible={rearOrbitVisible}
        />
      ))}
      <lineSegments geometry={tickGeo} renderOrder={5.5}>
        <shaderMaterial
          vertexShader={orbitVertex}
          fragmentShader={tickFragment}
          uniforms={tickUniforms}
          transparent
          depthTest
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </lineSegments>
    </group>
  );
}
