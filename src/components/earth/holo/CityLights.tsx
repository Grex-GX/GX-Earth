import { useEffect, useMemo, useState } from "react";
import type { ReactElement } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry } from "three";

import { HOLO_CYAN } from "@/lib/earth-config";
import { expandCityClusters } from "@/lib/city-clusters";
import { decodeCityLights } from "@/lib/city-lights";
import type { CityLightData } from "@/lib/city-lights";
import { MetropolitanGlow } from "./MetropolitanGlow";
import { cityLightFragment, cityLightVertex } from "./shaders";
import { colorUniform } from "./uniforms";
import type { SharedUniforms } from "./uniforms";

const EARTH_CITIES_URL = "/earth/earth-cities.bin";

// One draw call for all populated places; population weights stay on the GPU.
export function CityLights({
  shared,
  compact,
  visible = true,
  onLoaded,
}: {
  shared: SharedUniforms;
  compact: boolean;
  visible?: boolean;
  onLoaded: () => void;
}): ReactElement | null {
  const [cities, setCities] = useState<CityLightData | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function load(): Promise<void> {
      try {
        const response = await fetch(EARTH_CITIES_URL, { signal: controller.signal });
        if (!response.ok) {
          throw new Error("City-light data unavailable");
        }
        const decoded = decodeCityLights(await response.arrayBuffer());
        if (!controller.signal.aborted) {
          setCities(expandCityClusters(decoded, compact ? 16 : 48));
          onLoaded();
        }
      } catch {
        // The geographic surface remains usable if the optional light dataset fails.
        if (!controller.signal.aborted) {
          onLoaded();
        }
      }
    }
    void load();
    return () => {
      controller.abort();
    };
  }, [onLoaded, compact]);

  const geometry = useMemo(() => {
    if (cities === null) {
      return null;
    }
    const result = new BufferGeometry();
    result.setAttribute("position", new BufferAttribute(cities.positions, 3));
    result.setAttribute("aWeight", new BufferAttribute(cities.weights, 1));
    result.setAttribute("aPhase", new BufferAttribute(cities.phases, 1));
    return result;
  }, [cities]);
  const uniforms = useMemo(
    () => ({
      uTime: shared.uTime,
      uDetail: shared.uDetail,
      uScale: shared.uScale,
      uTone: shared.uTone,
      uCityIntensity: shared.uCityIntensity,
      uCityOpacity: shared.uCityOpacity,
      uSceneBrightness: shared.uSceneBrightness,
      uColor: colorUniform(HOLO_CYAN),
      uBlue: colorUniform("#8FEAFF"),
    }),
    [shared],
  );
  useEffect(
    () => () => {
      geometry?.dispose();
    },
    [geometry],
  );

  if (geometry === null || cities === null) {
    return null;
  }
  return (
    <group visible={visible}>
      <MetropolitanGlow cities={cities} compact={compact} shared={shared} />
      <points geometry={geometry} renderOrder={5} frustumCulled={false}>
        <shaderMaterial
          vertexShader={cityLightVertex}
          fragmentShader={cityLightFragment}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </points>
    </group>
  );
}
