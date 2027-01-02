import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { ReactElement, RefObject } from "react";
import { FrontSide } from "three";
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
import {
  computeTargetRotationVelocity,
  stepSmoothRotationVelocity,
} from "@/lib/earth-motion";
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
import type { SceneDiagnosticsRef } from "@/lib/diagnostics/scene-diagnostics";
import type { FlightBufferStore } from "@/lib/flights/flight-store";
import { EARTH_OCCLUSION_RADIUS, localToLatLng } from "@/lib/geo/coordinates";
import type { GestureInput } from "@/lib/gestures/gesture-input";
import type { RocketLaunchRecord } from "@/lib/rockets/types";
import type { SatelliteBufferStore } from "@/lib/satellites/satellite-store";
import type {
  ColorSettings,
  EarthLightingSettings,
  MarkerSizeSettings,
  RotationSettings,
  TransparencySettings,
} from "@/lib/settings/config-store";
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

function countCableSegments(builtCables: ReadonlyArray<BuiltCablePolylines>): number {
  let segs = 0;
  for (let c = 0; c < builtCables.length; c += 1) {
    const entry = builtCables[c];
    if (entry === undefined) {
      continue;
    }
    for (let p = 0; p < entry.polylines.length; p += 1) {
      const line = entry.polylines[p];
      if (line !== undefined && line.length >= 2) {
        segs += line.length - 1;
      }
    }
  }
  return segs;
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
  transparency,
  rotation,
  rotationPaused,
  markers,
  colors,
  diagnosticsRef,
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
  transparency: TransparencySettings;
  rotation: RotationSettings;
  rotationPaused: boolean;
  markers: MarkerSizeSettings;
  colors: ColorSettings;
  diagnosticsRef?: SceneDiagnosticsRef | undefined;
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
  const isDepthMode = transparency.profile === "depth";
  const spinVelocityRef = useRef<number>(
    computeTargetRotationVelocity(EARTH_SPIN, {
      autoRotate: rotation.autoRotate,
      speedPercent: rotation.speedPercent,
      direction: rotation.direction,
      paused: rotationPaused,
      interacting: false,
      reducedMotion: tier.reducedMotion,
    }),
  );
  const root = useRef<Group>(null);
  const spin = spinRef;
  const reported = useRef(false);
  const surfaceLoaded = useRef(false);
  const contoursLoaded = useRef(false);
  const citiesLoaded = useRef(false);
  const fpsFramesRef = useRef(0);
  const fpsAccumMsRef = useRef(0);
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
    shared.uAircraftColor.value.set(colors.aircraft);
    shared.uSatelliteColor.value.set(colors.satellites);
    shared.uRocketColor.value.set(colors.rockets);
    shared.uCableColor.value.set(colors.cables);
    shared.uCityColor.value.set(colors.cityLights);
    shared.uTrajectoryColor.value.set(colors.trajectories);
    shared.uBorderColor.value.set(colors.borders);
    shared.uAtmosphereColor.value.set(colors.atmosphere);
    if (root.current !== null) {
      syncSharedUniforms(root.current, shared);
    }
  }, [colors, shared]);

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
    shared.uEarthOceanOpacity.value = transparency.earthOceanOpacity;
    shared.uEarthContinentOpacity.value = transparency.earthContinentOpacity;
    shared.uRearAircraftOpacity.value = isDepthMode ? 0 : transparency.rearAircraftOpacity;
    shared.uRearSatelliteOpacity.value = isDepthMode ? 0 : transparency.rearSatelliteOpacity;
    shared.uRearOrbitOpacity.value = isDepthMode ? 0 : transparency.rearOrbitOpacity;
    shared.uDepthMode.value = isDepthMode ? 1 : 0;
    if (root.current !== null) {
      syncSharedUniforms(root.current, shared);
    }
    if (diagnosticsRef !== undefined) {
      fpsFramesRef.current += 1;
      fpsAccumMsRef.current += delta * 1000;
      if (fpsAccumMsRef.current >= 250) {
        const avgFrameMs = fpsAccumMsRef.current / Math.max(1, fpsFramesRef.current);
        const camPos = state.camera.position;
        const geo = localToLatLng(camPos.x, camPos.y, camPos.z);
        const yawOffsetDeg = ((spin.current?.rotation.y ?? 0) * 180) / Math.PI;
        const diag = diagnosticsRef.current;
        diag.renderingFps = avgFrameMs > 0 ? Math.round(1000 / avgFrameMs) : null;
        diag.frameTimeMs = avgFrameMs > 0 ? Math.round(avgFrameMs * 10) / 10 : null;
        diag.drawCalls = state.gl.info.render.calls;
        diag.triangles = state.gl.info.render.triangles;
        diag.geometries = state.gl.info.memory.geometries;
        diag.textures = state.gl.info.memory.textures;
        diag.dpr = state.viewport.dpr;
        diag.cameraDistance = Math.round(geo.radius * 100) / 100;
        diag.cameraLat = Math.round(geo.latDeg * 10) / 10;
        diag.cameraLng = Math.round(((((geo.lngDeg - yawOffsetDeg + 540) % 360) + 360) % 360 - 180) * 10) / 10;
        diag.instancedAircraft = flightsEnabled ? flightStore.visibleCount : 0;
        diag.instancedSatellites = satellitesEnabled ? satelliteStore.count : 0;
        diag.instancedRockets = rocketsEnabled ? launches.length : 0;
        diag.cableSegments = cablesEnabled ? countCableSegments(builtCables) : 0;
        diag.aircraftMarkerScale = markers.aircraftScale;
        diag.satelliteMarkerScale = markers.satelliteScale;

        diag.aircraftReceived = flightsEnabled ? flightStore.receivedCount : 0;
        diag.aircraftUnique = flightsEnabled ? flightStore.uniqueCount : 0;
        diag.aircraftDupCoords = flightsEnabled ? flightStore.duplicateCoordCount : 0;
        diag.aircraftMicroFiltered = flightsEnabled ? flightStore.microCellFilteredCount : 0;
        diag.aircraftOverlaps = flightsEnabled ? flightStore.renderedOverlapCount : 0;
        diag.aircraftStepMs = flightsEnabled ? flightStore.stepTimeMs : 0;
        diag.aircraftRegions.na = flightsEnabled ? flightStore.regionCounts.na : 0;
        diag.aircraftRegions.eu = flightsEnabled ? flightStore.regionCounts.eu : 0;
        diag.aircraftRegions.asia = flightsEnabled ? flightStore.regionCounts.asia : 0;
        diag.aircraftRegions.me = flightsEnabled ? flightStore.regionCounts.me : 0;
        diag.aircraftRegions.sa = flightsEnabled ? flightStore.regionCounts.sa : 0;
        diag.aircraftRegions.af = flightsEnabled ? flightStore.regionCounts.af : 0;
        diag.aircraftRegions.oc = flightsEnabled ? flightStore.regionCounts.oc : 0;
        diag.aircraftRegions.ocean = flightsEnabled ? flightStore.regionCounts.ocean : 0;

        diag.satellitesReceived = satellitesEnabled ? satelliteStore.receivedCount : 0;
        diag.satellitesUniqueIds = satellitesEnabled ? satelliteStore.uniqueIdCount : 0;
        diag.satellitesFiltered = satellitesEnabled
          ? satelliteStore.dockedFilteredCount + satelliteStore.colocatedFilteredCount
          : 0;
        diag.satellitesDupPositions = satellitesEnabled ? satelliteStore.duplicatePosCount : 0;
        diag.satellitesOverlapPairs = satellitesEnabled ? satelliteStore.overlapPairCount : 0;
        diag.satellitesPropagationMs = satellitesEnabled ? satelliteStore.propagationTimeMs : 0;
        diag.satelliteRegimes.leo = satellitesEnabled ? satelliteStore.regimeCounts.leo : 0;
        diag.satelliteRegimes.meo = satellitesEnabled ? satelliteStore.regimeCounts.meo : 0;
        diag.satelliteRegimes.geo = satellitesEnabled ? satelliteStore.regimeCounts.geo : 0;
        diag.satelliteRegimes.heo = satellitesEnabled ? satelliteStore.regimeCounts.heo : 0;
        fpsFramesRef.current = 0;
        fpsAccumMsRef.current = 0;
      }
    }
    if (spin.current !== null) {
      const hardStop = interacting.current || spinPaused || tier.reducedMotion;
      const targetVelocity = computeTargetRotationVelocity(EARTH_SPIN, {
        autoRotate: rotation.autoRotate,
        speedPercent: rotation.speedPercent,
        direction: rotation.direction,
        paused: rotationPaused,
        interacting: hardStop,
        reducedMotion: tier.reducedMotion,
      });
      spinVelocityRef.current = stepSmoothRotationVelocity(
        spinVelocityRef.current,
        targetVelocity,
        dt,
        hardStop,
      );
      spin.current.rotation.y += spinVelocityRef.current * dt;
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
          showRearSurface={!isDepthMode}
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
        {/* In DEPTH mode (v0.9.13 look), keep the occluder in the opaque queue so it runs
            after SpaceEnvironment's nebula dome (-20) and hides all rear geography & entities
            while letting the space background show softly through the glass oceans.
            In HOLOGRAPHIC / X-RAY modes (v0.9.14), keep it in the transparent queue at 5.3 so
            rear passes (0.45-0.56) and Earth surface (1.0-5.2) render before foreground (5.4-5.58). */}
        <mesh
          key={isDepthMode ? "depth-occluder-opaque" : "depth-occluder-holo"}
          renderOrder={5.3}
          frustumCulled={false}
        >
          <sphereGeometry args={[EARTH_OCCLUSION_RADIUS, tier.segments, tier.segments]} />
          {isDepthMode ? (
            <meshBasicMaterial colorWrite={false} depthWrite depthTest side={FrontSide} />
          ) : (
            <meshBasicMaterial
              colorWrite={false}
              depthWrite
              depthTest
              transparent
              opacity={0}
              side={FrontSide}
            />
          )}
        </mesh>
        <LiveAircraftLayer
          enabled={mode === "exploring" && flightsEnabled}
          compact={tier.segments < 90}
          extras={extras}
          shared={shared}
          store={flightStore}
          spinRef={spin}
          gesture={gesture}
          selectedIcao={selectedFlightIcao}
          markerScale={markers.aircraftScale}
          rearAircraftOpacity={isDepthMode ? 0 : transparency.rearAircraftOpacity}
          rearOrbitOpacity={isDepthMode ? 0 : transparency.rearOrbitOpacity}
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
          markerScale={markers.satelliteScale}
          rearSatelliteOpacity={isDepthMode ? 0 : transparency.rearSatelliteOpacity}
          rearOrbitOpacity={isDepthMode ? 0 : transparency.rearOrbitOpacity}
          onSelectSatellite={onSelectSatellite}
        />
        <LiveRocketsLayer
          enabled={mode === "exploring" && rocketsEnabled}
          shared={shared}
          launches={launches}
          spinRef={spin}
          selectedId={selectedLaunchId}
          rearRocketOpacity={isDepthMode ? 0 : transparency.rearAircraftOpacity}
          rearOrbitOpacity={isDepthMode ? 0 : transparency.rearOrbitOpacity}
          onSelectLaunch={onSelectLaunch}
        />
      </group>
      <Atmosphere segments={tier.segments} compact={tier.segments < 90} shared={shared} />
      <OrbitalSystem
        shared={shared}
        rearOrbitVisible={!isDepthMode && transparency.rearOrbitOpacity > 0.01}
      />
      {extras ? (
        <>
          <FloatingParticles count={tier.particles} shared={shared} />
        </>
      ) : null}
    </group>
  );
}
