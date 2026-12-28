import { Color } from "three";
import type { Object3D, ShaderMaterial } from "three";

// Uniform objects shared by every holographic material; HoloEarth writes them once per frame.
export type SharedUniforms = {
  uTime: { value: number };
  uDetail: { value: number };
  uScale: { value: number };
  uScanY: { value: number };
  uTone: { value: number };
  uCityIntensity: { value: number };
  uCityOpacity: { value: number };
  uBorderOpacity: { value: number };
  uAtmosphereGlow: { value: number };
  uTrajectoryOpacity: { value: number };
  uSceneBrightness: { value: number };
};

const SHARED_UNIFORM_KEYS: ReadonlyArray<keyof SharedUniforms> = [
  "uTime",
  "uDetail",
  "uScale",
  "uScanY",
  "uTone",
  "uCityIntensity",
  "uCityOpacity",
  "uBorderOpacity",
  "uAtmosphereGlow",
  "uTrajectoryOpacity",
  "uSceneBrightness",
];

function applySharedUniforms(material: ShaderMaterial, shared: SharedUniforms): void {
  const uniforms = material.uniforms;
  for (let i = 0; i < SHARED_UNIFORM_KEYS.length; i += 1) {
    const key = SHARED_UNIFORM_KEYS[i];
    if (key === undefined) {
      continue;
    }
    const target = uniforms[key];
    if (target !== undefined) {
      target.value = shared[key].value;
    }
  }
}

function hasMaterial(value: Object3D): value is Object3D & { material: unknown } {
  return "material" in value;
}

function isShaderMaterial(value: unknown): value is ShaderMaterial {
  return (
    typeof value === "object" &&
    value !== null &&
    "isShaderMaterial" in value &&
    value.isShaderMaterial === true &&
    "uniforms" in value
  );
}

// R3F shallow-clones ShaderMaterial uniform entries, severing shared { value } references.
// Traverse the scene subtree directly so live values (uScale, uTone, uDetail, uTime, uScanY) propagate.
export function syncSharedUniforms(root: Object3D, shared: SharedUniforms): void {
  root.traverse((obj) => {
    if (!hasMaterial(obj)) {
      return;
    }
    const mat = obj.material;
    if (isShaderMaterial(mat)) {
      applySharedUniforms(mat, shared);
      return;
    }
    if (Array.isArray(mat)) {
      for (let i = 0; i < mat.length; i += 1) {
        const item = mat[i];
        if (isShaderMaterial(item)) {
          applySharedUniforms(item, shared);
        }
      }
    }
  });
}

export function createSharedUniforms(): SharedUniforms {
  return {
    uTime: { value: 0 },
    uDetail: { value: 0 },
    uScale: { value: 800 },
    uScanY: { value: 0 },
    uTone: { value: 1 },
    uCityIntensity: { value: 1 },
    uCityOpacity: { value: 1 },
    uBorderOpacity: { value: 1 },
    uAtmosphereGlow: { value: 1 },
    uTrajectoryOpacity: { value: 1 },
    uSceneBrightness: { value: 1 },
  };
}

export type ColorUniform = { value: Color };

export function colorUniform(hex: string): ColorUniform {
  return { value: new Color(hex) };
}
