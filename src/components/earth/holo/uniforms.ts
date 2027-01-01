import { Color } from "three";
import type { Object3D, ShaderMaterial } from "three";

import {
  DEFAULT_COLOR_SETTINGS,
  DEFAULT_LIGHTING_SETTINGS,
  DEFAULT_TRANSPARENCY_SETTINGS,
} from "@/lib/settings/config-store";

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
  uEarthOceanOpacity: { value: number };
  uEarthContinentOpacity: { value: number };
  uRearAircraftOpacity: { value: number };
  uRearSatelliteOpacity: { value: number };
  uRearOrbitOpacity: { value: number };
  uDepthMode: { value: number };
  uAircraftColor: { value: Color };
  uSatelliteColor: { value: Color };
  uRocketColor: { value: Color };
  uCableColor: { value: Color };
  uCityColor: { value: Color };
  uTrajectoryColor: { value: Color };
  uBorderColor: { value: Color };
  uAtmosphereColor: { value: Color };
};

type NumericUniformKey =
  | "uTime"
  | "uDetail"
  | "uScale"
  | "uScanY"
  | "uTone"
  | "uCityIntensity"
  | "uCityOpacity"
  | "uBorderOpacity"
  | "uAtmosphereGlow"
  | "uTrajectoryOpacity"
  | "uSceneBrightness"
  | "uEarthOceanOpacity"
  | "uEarthContinentOpacity"
  | "uRearAircraftOpacity"
  | "uRearSatelliteOpacity"
  | "uRearOrbitOpacity"
  | "uDepthMode";

type ColorUniformKey =
  | "uAircraftColor"
  | "uSatelliteColor"
  | "uRocketColor"
  | "uCableColor"
  | "uCityColor"
  | "uTrajectoryColor"
  | "uBorderColor"
  | "uAtmosphereColor";

const NUMERIC_UNIFORM_KEYS: ReadonlyArray<NumericUniformKey> = [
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
  "uEarthOceanOpacity",
  "uEarthContinentOpacity",
  "uRearAircraftOpacity",
  "uRearSatelliteOpacity",
  "uRearOrbitOpacity",
  "uDepthMode",
];

const COLOR_UNIFORM_KEYS: ReadonlyArray<ColorUniformKey> = [
  "uAircraftColor",
  "uSatelliteColor",
  "uRocketColor",
  "uCableColor",
  "uCityColor",
  "uTrajectoryColor",
  "uBorderColor",
  "uAtmosphereColor",
];

function isThreeColor(value: unknown): value is Color {
  return typeof value === "object" && value !== null && "isColor" in value && value.isColor === true;
}

function applySharedUniforms(material: ShaderMaterial, shared: SharedUniforms): void {
  const uniforms = material.uniforms;
  for (let i = 0; i < NUMERIC_UNIFORM_KEYS.length; i += 1) {
    const key = NUMERIC_UNIFORM_KEYS[i];
    if (key === undefined) {
      continue;
    }
    const target = uniforms[key];
    if (target !== undefined) {
      target.value = shared[key].value;
    }
  }
  for (let i = 0; i < COLOR_UNIFORM_KEYS.length; i += 1) {
    const key = COLOR_UNIFORM_KEYS[i];
    if (key === undefined) {
      continue;
    }
    const target = uniforms[key];
    if (target !== undefined && isThreeColor(target.value)) {
      target.value.copy(shared[key].value);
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
// Traverse the scene subtree directly so live lighting and color values always propagate.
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
    uCityIntensity: { value: DEFAULT_LIGHTING_SETTINGS.cityIntensity },
    uCityOpacity: { value: DEFAULT_LIGHTING_SETTINGS.cityOpacity },
    uBorderOpacity: { value: DEFAULT_LIGHTING_SETTINGS.borderOpacity },
    uAtmosphereGlow: { value: DEFAULT_LIGHTING_SETTINGS.atmosphereGlow },
    uTrajectoryOpacity: { value: DEFAULT_LIGHTING_SETTINGS.trajectoryOpacity },
    uSceneBrightness: { value: DEFAULT_LIGHTING_SETTINGS.sceneBrightness },
    uEarthOceanOpacity: { value: DEFAULT_TRANSPARENCY_SETTINGS.earthOceanOpacity },
    uEarthContinentOpacity: { value: DEFAULT_TRANSPARENCY_SETTINGS.earthContinentOpacity },
    uRearAircraftOpacity: { value: DEFAULT_TRANSPARENCY_SETTINGS.rearAircraftOpacity },
    uRearSatelliteOpacity: { value: DEFAULT_TRANSPARENCY_SETTINGS.rearSatelliteOpacity },
    uRearOrbitOpacity: { value: DEFAULT_TRANSPARENCY_SETTINGS.rearOrbitOpacity },
    uDepthMode: { value: DEFAULT_TRANSPARENCY_SETTINGS.profile === "depth" ? 1 : 0 },
    uAircraftColor: { value: new Color(DEFAULT_COLOR_SETTINGS.aircraft) },
    uSatelliteColor: { value: new Color(DEFAULT_COLOR_SETTINGS.satellites) },
    uRocketColor: { value: new Color(DEFAULT_COLOR_SETTINGS.rockets) },
    uCableColor: { value: new Color(DEFAULT_COLOR_SETTINGS.cables) },
    uCityColor: { value: new Color(DEFAULT_COLOR_SETTINGS.cityLights) },
    uTrajectoryColor: { value: new Color(DEFAULT_COLOR_SETTINGS.trajectories) },
    uBorderColor: { value: new Color(DEFAULT_COLOR_SETTINGS.borders) },
    uAtmosphereColor: { value: new Color(DEFAULT_COLOR_SETTINGS.atmosphere) },
  };
}

export type ColorUniform = { value: Color };

export function colorUniform(hex: string): ColorUniform {
  return { value: new Color(hex) };
}
