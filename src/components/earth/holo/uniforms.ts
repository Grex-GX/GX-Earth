import { Color, ShaderMaterial } from "three";
import type { Object3D } from "three";

// Uniform objects shared by every holographic material; HoloEarth writes them once per frame.
export type SharedUniforms = {
  uTime: { value: number };
  uDetail: { value: number };
  uScale: { value: number };
  uScanY: { value: number };
  uTone: { value: number };
};

const SHARED_UNIFORM_KEYS: ReadonlyArray<keyof SharedUniforms> = [
  "uTime",
  "uDetail",
  "uScale",
  "uScanY",
  "uTone",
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

// R3F shallow-clones ShaderMaterial uniform entries, severing shared { value } references.
// Traverse the scene subtree directly so live values (uScale, uTone, uDetail, uTime, uScanY) propagate.
export function syncSharedUniforms(root: Object3D, shared: SharedUniforms): void {
  root.traverse((obj) => {
    const candidate = obj as { material?: unknown };
    const mat = candidate.material;
    if (mat instanceof ShaderMaterial) {
      applySharedUniforms(mat, shared);
      return;
    }
    if (Array.isArray(mat)) {
      for (let i = 0; i < mat.length; i += 1) {
        const item = mat[i];
        if (item instanceof ShaderMaterial) {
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
  };
}

export type ColorUniform = { value: Color };

export function colorUniform(hex: string): ColorUniform {
  return { value: new Color(hex) };
}
