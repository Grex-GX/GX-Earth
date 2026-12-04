import { useEffect, useMemo } from "react";
import type { ReactElement } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry } from "three";

import { latLngToVector } from "@/lib/land-sampling";
import { HOLO_BLUE } from "@/lib/earth-config";
import { gridFragment, pulseLineVertex } from "./shaders";
import { colorUniform } from "./uniforms";
import type { SharedUniforms } from "./uniforms";

const RADIUS = 1.003;
// Fine cyan-white for the main graticule.
const HOLO_GRID = "#BFEFFF";

function buildGrid(stepDeg: number, skipDeg: number): BufferGeometry {
  const pts: Array<number> = [];
  const seg = 96;
  const rad = Math.PI / 180;
  const push = (lat: number, lng: number): void => {
    const [x, y, z] = latLngToVector(lat, lng);
    pts.push(x * RADIUS, y * RADIUS, z * RADIUS);
  };
  for (let lat = -90 + stepDeg; lat < 90; lat += stepDeg) {
    if (skipDeg > 0 && lat % skipDeg === 0) {
      continue;
    }
    for (let i = 0; i < seg; i++) {
      push(lat * rad, (i / seg) * 2 * Math.PI);
      push(lat * rad, ((i + 1) / seg) * 2 * Math.PI);
    }
  }
  for (let lng = 0; lng < 360; lng += stepDeg) {
    if (skipDeg > 0 && lng % skipDeg === 0) {
      continue;
    }
    for (let i = 0; i < seg / 2; i++) {
      push(-Math.PI / 2 + (i / (seg / 2)) * Math.PI, lng * rad);
      push(-Math.PI / 2 + ((i + 1) / (seg / 2)) * Math.PI, lng * rad);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(pts), 3));
  g.setAttribute("aT", new BufferAttribute(new Float32Array(pts.length / 3), 1));
  return g;
}

function Grid({
  step,
  skip,
  base,
  gain,
  color,
  shared,
}: {
  step: number;
  skip: number;
  base: number;
  gain: number;
  color: string;
  shared: SharedUniforms;
}): ReactElement {
  const geometry = useMemo(() => buildGrid(step, skip), [step, skip]);
  const uniforms = useMemo(
    () => ({
      uDetail: shared.uDetail,
      uBase: { value: base },
      uGain: { value: gain },
      uColor: colorUniform(color),
    }),
    [shared, base, gain, color],
  );
  useEffect(
    () => () => {
      geometry.dispose();
    },
    [geometry],
  );
  return (
    <lineSegments geometry={geometry} renderOrder={4}>
      <shaderMaterial
        vertexShader={pulseLineVertex}
        fragmentShader={gridFragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
      />
    </lineSegments>
  );
}

export function GridLines({
  shared,
  fine,
}: {
  shared: SharedUniforms;
  fine: boolean;
}): ReactElement {
  return (
    <group>
      <Grid step={30} skip={0} base={0.2} gain={0.06} color={HOLO_GRID} shared={shared} />
      <Grid
        step={fine ? 10 : 15}
        skip={30}
        base={0.04}
        gain={0.02}
        color={HOLO_BLUE}
        shared={shared}
      />
    </group>
  );
}
