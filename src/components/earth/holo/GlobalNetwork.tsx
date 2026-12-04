import { useEffect, useMemo } from "react";
import type { ReactElement } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry } from "three";
import { CITY_CORE, HOLO_CYAN } from "@/lib/earth-config";
import { buildNetworkData } from "@/lib/network-geometry";
import { colorUniform } from "./uniforms";
import type { SharedUniforms } from "./uniforms";

const lineVertex = `
  attribute float aT;
  attribute float aPhase;
  varying float vT;
  varying float vPhase;
  varying float vFront;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vT = aT; vPhase = aPhase;
    vFront = smoothstep(-0.08, 0.25, dot(normalize(normalMatrix * position), normalize(-mv.xyz)));
    gl_Position = projectionMatrix * mv;
  }
`;
const lineFragment = `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uDetail;
  varying float vT;
  varying float vPhase;
  varying float vFront;
  void main() {
    float cycle = fract(uTime * 0.035 + vPhase);
    float activation = smoothstep(0.02, 0.12, cycle) * (1.0 - smoothstep(0.62, 0.78, cycle));
    float head = clamp((cycle - 0.1) / 0.55, 0.0, 1.0);
    float trail = exp(-pow((vT - head) * 26.0, 2.0)) * activation;
    float alpha = (0.58 + trail * 0.65) * mix(0.07, 1.0, vFront) * mix(0.42, 1.0, uDetail);
    gl_FragColor = vec4(uColor, alpha);
  }
`;
const nodeVertex = `
  uniform float uScale;
  uniform float uTime;
  attribute float aHub;
  attribute float aPhase;
  varying float vFront;
  varying float vBreath;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vFront = smoothstep(-0.08, 0.22, dot(normalize(normalMatrix * position), normalize(-mv.xyz)));
    vBreath = 0.94 + 0.06 * sin(uTime * 0.45 + aPhase * 6.2831853);
    gl_PointSize = clamp((0.015 + aHub * 0.01) * uScale / -mv.z, 5.0, 26.0);
    gl_Position = projectionMatrix * mv;
  }
`;
const nodeFragment = `
  uniform vec3 uColor;
  uniform vec3 uCore;
  uniform float uDetail;
  varying float vFront;
  varying float vBreath;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float core = 1.0 - smoothstep(0.12, 0.32, d);
    float halo = exp(-d*d*5.0) * (1.0 - smoothstep(0.6, 1.0, d));
    float alpha = (core + halo * 0.48) * mix(0.04, 1.0, vFront) * vBreath * mix(0.55, 1.0, uDetail);
    gl_FragColor = vec4(mix(uColor, uCore, core * 0.75) * (1.0 + core * 0.4), alpha);
  }
`;
const pulseVertex = `
  uniform float uScale;
  uniform float uTime;
  attribute vec3 aFrom;
  attribute vec3 aTo;
  attribute float aLift;
  attribute float aPhase;
  varying float vFront;
  varying float vBreath;
  void main() {
    float cycle = fract(uTime * 0.035 + aPhase);
    float t = clamp((cycle - 0.1) / 0.55, 0.0, 1.0);
    float angle = acos(clamp(dot(aFrom, aTo), -1.0, 1.0));
    vec3 p = (sin((1.0-t)*angle)*aFrom + sin(t*angle)*aTo) / max(sin(angle), 0.00001);
    p *= 1.012 + sin(t*3.14159265)*aLift;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vFront = smoothstep(-0.08, 0.25, dot(normalize(normalMatrix * p), normalize(-mv.xyz)));
    vBreath = smoothstep(0.08, 0.16, cycle) * (1.0-smoothstep(0.6, 0.7, cycle));
    gl_PointSize = clamp(0.009 * uScale / -mv.z, 2.5, 12.0);
    gl_Position = projectionMatrix * mv;
  }
`;

export function GlobalNetwork({
  shared,
  compact,
}: {
  shared: SharedUniforms;
  compact: boolean;
}): ReactElement {
  const geometry = useMemo(() => {
    const data = buildNetworkData(compact);
    const lines = new BufferGeometry();
    lines.setAttribute("position", new BufferAttribute(data.positions, 3));
    lines.setAttribute("aT", new BufferAttribute(data.progress, 1));
    lines.setAttribute("aPhase", new BufferAttribute(data.phases, 1));
    const nodes = new BufferGeometry();
    nodes.setAttribute("position", new BufferAttribute(data.nodes, 3));
    nodes.setAttribute("aHub", new BufferAttribute(data.hubs, 1));
    nodes.setAttribute("aPhase", new BufferAttribute(data.nodePhases, 1));
    const pulses = new BufferGeometry();
    pulses.setAttribute("position", new BufferAttribute(data.from, 3));
    pulses.setAttribute("aFrom", new BufferAttribute(data.from, 3));
    pulses.setAttribute("aTo", new BufferAttribute(data.to, 3));
    pulses.setAttribute("aLift", new BufferAttribute(data.lifts, 1));
    pulses.setAttribute("aPhase", new BufferAttribute(data.routePhases, 1));
    return { lines, nodes, pulses };
  }, [compact]);
  const uniforms = useMemo(
    () => ({
      uColor: colorUniform(HOLO_CYAN),
      uCore: colorUniform(CITY_CORE),
      uTime: shared.uTime,
      uDetail: shared.uDetail,
      uScale: shared.uScale,
    }),
    [shared],
  );
  useEffect(
    () => () => {
      geometry.lines.dispose();
      geometry.nodes.dispose();
      geometry.pulses.dispose();
    },
    [geometry],
  );
  return (
    <group>
      <lineSegments geometry={geometry.lines} renderOrder={5.2} frustumCulled={false}>
        <shaderMaterial
          vertexShader={lineVertex}
          fragmentShader={lineFragment}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          depthTest={false}
          blending={AdditiveBlending}
        />
      </lineSegments>
      <points geometry={geometry.nodes} renderOrder={5.3} frustumCulled={false}>
        <shaderMaterial
          vertexShader={nodeVertex}
          fragmentShader={nodeFragment}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          depthTest={false}
          blending={AdditiveBlending}
        />
      </points>
      <points geometry={geometry.pulses} renderOrder={5.4} frustumCulled={false}>
        <shaderMaterial
          vertexShader={pulseVertex}
          fragmentShader={nodeFragment}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          depthTest={false}
          blending={AdditiveBlending}
        />
      </points>
    </group>
  );
}
