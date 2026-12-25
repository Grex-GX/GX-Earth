import { Color } from "three";

// Uniform objects shared by every holographic material; HoloEarth writes them once per frame.
export type SharedUniforms = {
  uTime: { value: number };
  uDetail: { value: number };
  uScale: { value: number };
  uScanY: { value: number };
  uTone: { value: number };
};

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
