import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { ReactElement, RefObject } from "react";
import type { Group } from "three";

import {
  CAMERA_FOV,
  DETAIL_EASE,
  EARTH_SPIN,
  EARTH_START_YAW,
  EARTH_TILT,
  HOLO_CYAN,
  LANDING_DOT_SHARE,
  LAND_DOT_SIZE,
  SCAN_SPEED,
  surfaceToneForViewport,
  viewportKind,
} from "@/lib/earth-config";
import type { ExperienceMode } from "@/lib/earth-config";
import { automaticRotationDelta } from "@/lib/earth-motion";
import { Atmosphere } from "./Atmosphere";
import { CityLights } from "./holo/CityLights";
import { DotLayer } from "./holo/DotLayer";
import { FloatingParticles } from "./holo/FloatingParticles";
import { GeographicSurface } from "./holo/GeographicSurface";
import { GeographicContours } from "./holo/GeographicContours";
import { GridLines } from "./holo/GridLines";
import { HoloShells } from "./holo/HoloShells";
import { LiveAircraftLayer } from "./holo/LiveAircraftLayer";
import type { HoveredFlight } from "./holo/LiveAircraftLayer";
import { LiveCablesLayer } from "./holo/LiveCablesLayer";
import { LiveRocketsLayer } from "./holo/LiveRocketsLayer";
import { LiveSatellitesLayer } from "./holo/LiveSatellitesLayer";
import { OrbitalSystem } from "./holo/OrbitalSystem";
import { PulseLines } from "./holo/PulseLines";
import { createSharedUniforms, syncSharedUniforms } from "./holo/uniforms";
import { useLandMask } from "./holo/useLandMask";
import type { BuiltCablePolylines } from "@/lib/cables/geometry";
import type { FlightBufferStore } from "@/lib/flights/flight-store";
import type { GestureInput } from "@/lib/gestures/gesture-input";
import type { RocketLaunchRecord } from "@/lib/rockets/types";
import type { SatelliteBufferStore } from "@/lib/satellites/satellite-store";
import type { EarthLightingSettings } from "@/lib/settings/config-store";
import type { QualityTier } from "./useQualityTier";

const HALF_FOV_TAN = Math.tan(((CAMERA_FOV / 2) * Math.PI) / 180);

declare global {
  interface Window {
    earthDebug?: {
      snapshot: () => {
        yaw: number;
        detail: number;
        interacting: boolean;
        distance: number;
        camera: Array<number>;
        drawCalls: number;
        triangles: number;
      };
      face: (lngDeg: number, latDeg: number) => void;
    };
  }
}

// One holographic planet for both screens; `detail` eases in extra layers while exploring.
export function HoloEarth({
  mode,
  tier,
  extras,
  interacting,
  spinRef,
  spinPaused,
  flightsEnabled,
  flightStore,
  satellitesEnabled,
  satelliteStore,
  rocketsEnabled,
  launches,
  cablesEnabled,
  builtCables,
  cityLightsVisible,
  bordersVisible,
  trajectoriesVisible,
  lighting,
  gesture,
  selectedFlightIcao,
  selectedSatelliteId,
  selectedLaunchId,
  selectedCableId,
  onSelectFlight,
  onSelectSatellite,
  onSelectLaunch,
  onSelectCable,
  onHoverFlight,
  onReticleLabel,
  onReady,
}: {
  mode: ExperienceMode;
  tier: QualityTier;
  extras: boolean;
  interacting: RefObject<boolean>;
  spinRef: RefObject<Group | null>;
  spinPaused: boolean;
  flightsEnabled: boolean;
  flightStore: FlightBufferStore;
  satellitesEnabled: boolean;
  satelliteStore: SatelliteBufferStore;
  rocketsEnabled: boolean;
  launches: ReadonlyArray<RocketLaunchRecord>;
  cablesEnabled: boolean;
  builtCables: ReadonlyArray<BuiltCablePolylines>;
  cityLightsVisible: boolean;
  bordersVisible: boolean;
  trajectoriesVisible: boolean;
  lighting: EarthLightingSettings;
  gesture: GestureInput;
  selectedFlightIcao: string | null;
  selectedSatelliteId: string | null;
  selectedLaunchId: string | null;
  selectedCableId: string | null;
  onSelectFlight: (icao24: string | null) => void;
  onSelectSatellite: (noradId: string | null) => void;
  onSelectLaunch: (launchId: string | null) => void;
  onSelectCable: (cableId: string | null) => void;
  onHoverFlight: (hovered: HoveredFlight | null) => void;
  onReticleLabel: (label: string | null) => void;
  onReady: () => void;
}): ReactElement {
  const mask = useLandMask();
  const shared = useMemo(createSharedUniforms, []);
  const root = useRef<Group>(null);
  const spin = spinRef;
  const reported = useRef(false);
  const surfaceLoaded = useRef(false);
  const contoursLoaded = useRef(false);
  const citiesLoaded = useRef(false);
  const sceneState = useThree();
  const handleSurfaceLoaded = useCallback((): void => {
    surfaceLoaded.current = true;
  }, []);
  const handleContoursLoaded = useCallback((): void => {
    contoursLoaded.current = true;
  }, []);
  const handleCitiesLoaded = useCallback((): void => {
    citiesLoaded.current = true;
  }, []);

  useEffect(() => {
    if (import.meta.env.DEV) {
      window.earthDebug = {
        snapshot: () => ({
          yaw: spin.current?.rotation.y ?? 0,
          detail: shared.uDetail.value,
          interacting: interacting.current,
          distance: sceneState.camera.position.length(),
          camera: sceneState.camera.position.toArray(),
          drawCalls: sceneState.gl.info.render.calls,
          triangles: sceneState.gl.info.render.triangles,
        }),
        // Turns the globe and tilts the camera so a longitude/latitude faces the viewer.
        face: (lngDeg, latDeg) => {
          const cam = sceneState.camera.position;
          const len = cam.length();
          const lat = (latDeg * Math.PI) / 180;
          const theta = Math.atan2(cam.x, cam.z);
          cam.set(
            len * Math.cos(lat) * Math.sin(theta),
            len * Math.sin(lat),
            len * Math.cos(lat) * Math.cos(theta),
          );
          sceneState.camera.lookAt(0, 0, 0);
          if (spin.current !== null) {
            spin.current.rotation.y = theta - (lngDeg * Math.PI) / 180;
          }
        },
      };
    }
    return () => {
      delete window.earthDebug;
    };
  }, [sceneState, shared, interacting]);

  useEffect(() => {
    if (tier.reducedMotion) {
      shared.uDetail.value = mode === "exploring" ? 1 : 0;
      if (root.current !== null) {
        syncSharedUniforms(root.current, shared);
      }
    }
  }, [mode, tier.reducedMotion, shared]);

  // Single stepper for the hologram: time, detail blend, scan line, spin, point scale.
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const motion = tier.reducedMotion ? 0 : 1;
    shared.uTime.value += dt * motion;
    const target = mode === "exploring" ? 1 : 0;
    shared.uDetail.value += (target - shared.uDetail.value) * (1 - Math.exp(-DETAIL_EASE * dt));
    shared.uScanY.value = Math.sin(shared.uTime.value * SCAN_SPEED) * 1.05;
    shared.uScale.value = (state.size.height * state.viewport.dpr) / (2 * HALF_FOV_TAN);
    shared.uTone.value = surfaceToneForViewport(viewportKind(state.size.width, state.size.height));
    shared.uCityIntensity.value = lighting.cityIntensity;
    shared.uCityOpacity.value = cityLightsVisible ? lighting.cityOpacity : 0;
    shared.uBorderOpacity.value = bordersVisible ? lighting.borderOpacity : 0;
    shared.uAtmosphereGlow.value = lighting.atmosphereGlow;
    shared.uTrajectoryOpacity.value = trajectoriesVisible ? lighting.trajectoryOpacity : 0;
    shared.uSceneBrightness.value = lighting.sceneBrightness;
    if (root.current !== null) {
      syncSharedUniforms(root.current, shared);
    }
    if (spin.current !== null) {
      spin.current.rotation.y += automaticRotationDelta(
        dt,
        EARTH_SPIN,
        interacting.current || spinPaused,
        tier.reducedMotion,
      );
    }
    if (
      mask !== null &&
      surfaceLoaded.current &&
      contoursLoaded.current &&
      citiesLoaded.current &&
      !reported.current
    ) {
      reported.current = true;
      onReady();
    }
  });

  return (
    <group ref={root} rotation={[EARTH_TILT * 0.4, 0, 0.08]}>
      <group ref={spin} rotation={[0, EARTH_START_YAW, 0]}>
        <GeographicSurface
          shared={shared}
          segments={tier.segments}
          onLoaded={handleSurfaceLoaded}
        />
        <GeographicContours
          shared={shared}
          compact={tier.segments < 90}
          bordersVisible={bordersVisible}
          onLoaded={handleContoursLoaded}
        />
        <CityLights
          shared={shared}
          compact={tier.segments < 90}
          visible={cityLightsVisible}
          onLoaded={handleCitiesLoaded}
        />
        <HoloShells shared={shared} segments={tier.segments} geodesic={false} />
        <GridLines shared={shared} fine={extras} />
        {mask === null ? null : (
          <>
            <DotLayer
              mask={mask}
              total={tier.landTotal}
              land
              size={LAND_DOT_SIZE}
              share={LANDING_DOT_SHARE}
              intensity={0.04}
              color={HOLO_CYAN}
              hot={HOLO_CYAN}
              shared={shared}
            />
          </>
        )}
        <PulseLines kind="connections" compact={tier.segments < 90} shared={shared} />
        <LiveCablesLayer
          enabled={mode === "exploring" && cablesEnabled}
          shared={shared}
          built={builtCables}
          spinRef={spin}
          selectedId={selectedCableId}
          onSelectCable={onSelectCable}
        />
        <LiveAircraftLayer
          enabled={mode === "exploring" && flightsEnabled}
          compact={tier.segments < 90}
          extras={extras}
          shared={shared}
          store={flightStore}
          spinRef={spin}
          gesture={gesture}
          selectedIcao={selectedFlightIcao}
          onSelectFlight={onSelectFlight}
          onHoverFlight={onHoverFlight}
          onReticleLabel={onReticleLabel}
        />
        <LiveSatellitesLayer
          enabled={mode === "exploring" && satellitesEnabled}
          shared={shared}
          store={satelliteStore}
          spinRef={spin}
          selectedId={selectedSatelliteId}
          onSelectSatellite={onSelectSatellite}
        />
        <LiveRocketsLayer
          enabled={mode === "exploring" && rocketsEnabled}
          shared={shared}
          launches={launches}
          spinRef={spin}
          selectedId={selectedLaunchId}
          onSelectLaunch={onSelectLaunch}
        />
      </group>
      <Atmosphere segments={tier.segments} compact={tier.segments < 90} shared={shared} />
      <OrbitalSystem shared={shared} />
      {extras ? (
        <>
          <FloatingParticles count={tier.particles} shared={shared} />
        </>
      ) : null}
    </group>
  );
}
