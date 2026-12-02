import { AdditiveBlending, BackSide, Color, FrontSide } from "three";
import type { ReactElement } from "react";

const vertexShader = `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

const haloFragment = `
  uniform vec3 uColor;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float d = -dot(vNormal, vView);
    float i = smoothstep(0.05, 0.62, d);
    gl_FragColor = vec4(uColor, 1.0) * i * i * i * 0.8;
  }
`;

const rimFragment = `
  uniform vec3 uColor;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float d = dot(vNormal, vView);
    float i = pow(1.0 - clamp(d, 0.0, 1.0), 3.0);
    gl_FragColor = vec4(uColor, 1.0) * i * 2.0;
  }
`;

const haloUniforms = { uColor: { value: new Color("#168bff") } };
const outerUniforms = { uColor: { value: new Color("#0a3d8f") } };
const rimUniforms = { uColor: { value: new Color("#00c8ff") } };

export function Atmosphere({ segments }: { segments: number }): ReactElement {
  return (
    <group>
      <mesh scale={1.32}>
        <sphereGeometry args={[1, segments, segments]} />
        <shaderMaterial
          vertexShader={vertexShader}
          fragmentShader={haloFragment}
          uniforms={outerUniforms}
          side={BackSide}
          blending={AdditiveBlending}
          transparent
          depthWrite={false}
        />
      </mesh>
      <mesh scale={1.16}>
        <sphereGeometry args={[1, segments, segments]} />
        <shaderMaterial
          vertexShader={vertexShader}
          fragmentShader={haloFragment}
          uniforms={haloUniforms}
          side={BackSide}
          blending={AdditiveBlending}
          transparent
          depthWrite={false}
        />
      </mesh>
      <mesh scale={1.012}>
        <sphereGeometry args={[1, segments, segments]} />
        <shaderMaterial
          vertexShader={vertexShader}
          fragmentShader={rimFragment}
          uniforms={rimUniforms}
          side={FrontSide}
          blending={AdditiveBlending}
          transparent
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
