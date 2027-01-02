import { PerformanceMonitor } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useCallback, useRef, useState } from "react";
import type { ReactElement, RefObject } from "react";
import type { Group } from "three";

import type { BuiltCablePolylines } from "@/lib/cables/geometry";
import type { SceneDiagnosticsRef } from "@/lib/diagnostics/scene-diagnostics";
import { DEFAULT_SPACE_THEME } from "@/lib/earth-config";
import type { ExperienceMode } from "@/lib/earth-config";
import type { FlightBufferStore } from "@/lib/flights/flight-store";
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
import { CameraRig } from "./CameraRig";
import type { CameraFocusCommand } from "./CameraRig";
import { HoloEarth } from "./HoloEarth";
import type { HoveredFlight } from "./holo/LiveAircraftLayer";
import { OrbitRing } from "./OrbitRing";
import { SpaceEnvironment } from "./space/SpaceEnvironment";
import { useQualityTier } from "./useQualityTier";

export function EarthScene({
  mode,
  gesture,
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
  selectedFlightIcao,
  selectedSatelliteId,
  selectedLaunchId,
  selectedCableId,
  focusCommand,
  onSelectFlight,
  onSelectSatellite,
  onSelectLaunch,
  onSelectCable,
  onHoverFlight,
  onFocusRelease,
  onReticleLabel,
  cameraAnchorRef,
  onReady,
}: {
  mode: ExperienceMode;
  gesture: GestureInput;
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
  selectedFlightIcao: string | null;
  selectedSatelliteId: string | null;
  selectedLaunchId: string | null;
  selectedCableId: string | null;
  focusCommand: CameraFocusCommand | null;
  onSelectFlight: (icao24: string | null) => void;
  onSelectSatellite: (noradId: string | null) => void;
  onSelectLaunch: (launchId: string | null) => void;
  onSelectCable: (cableId: string | null) => void;
  onHoverFlight: (hovered: HoveredFlight | null) => void;
  onFocusRelease: () => void;
  onReticleLabel: (label: string | null) => void;
  cameraAnchorRef: RefObject<{ lat: number; lng: number }>;
  onReady: () => void;
}): ReactElement {
  const tier = useQualityTier();
  const interacting = useRef(false);
  const spinRef = useRef<Group | null>(null);
  // 0 = full, 1 = lower pixel ratio, 2 = also drop exploration extras.
  const [degrade, setDegrade] = useState(0);
  const maxDpr = degrade > 0 ? 1 : tier.maxDpr;
  const getSelectedLocalPosition = useCallback((): readonly [number, number, number] | null => {
    if (selectedSatelliteId !== null) {
      return satelliteStore.getLocalPositionById(selectedSatelliteId);
    }
    if (selectedFlightIcao !== null) {
      const idx = flightStore.getIndexByIcao(selectedFlightIcao);
      if (idx >= 0 && idx < flightStore.visibleCount) {
        return [
          flightStore.posX[idx] ?? 0,
          flightStore.posY[idx] ?? 0,
          flightStore.posZ[idx] ?? 0,
        ];
      }
    }
    return null;
  }, [selectedSatelliteId, satelliteStore, selectedFlightIcao, flightStore]);

  return (
    <Canvas
      className="absolute inset-0"
      dpr={[1, maxDpr]}
      gl={{
        antialias: tier.antialias,
        powerPreference: "high-performance",
        stencil: false,
        alpha: false,
      }}
    >
      <PerformanceMonitor
        bounds={(refreshrate) => [Math.min(30, refreshrate * 0.5), Math.min(55, refreshrate * 0.85)]}
        onDecline={() => {
          setDegrade((d) => Math.min(2, d + 1));
        }}
      />
      <color attach="background" args={["#010308"]} />
      <SpaceEnvironment tier={tier} extras={degrade < 2} theme={DEFAULT_SPACE_THEME} />
      <HoloEarth
        mode={mode}
        tier={tier}
        extras={degrade < 2}
        interacting={interacting}
        spinRef={spinRef}
        spinPaused={
          selectedFlightIcao !== null ||
          selectedSatelliteId !== null ||
          selectedLaunchId !== null ||
          selectedCableId !== null
        }
        flightsEnabled={flightsEnabled}
        flightStore={flightStore}
        satellitesEnabled={satellitesEnabled}
        satelliteStore={satelliteStore}
        rocketsEnabled={rocketsEnabled}
        launches={launches}
        cablesEnabled={cablesEnabled}
        builtCables={builtCables}
        cityLightsVisible={cityLightsVisible}
        bordersVisible={bordersVisible}
        trajectoriesVisible={trajectoriesVisible}
        lighting={lighting}
        transparency={transparency}
        rotation={rotation}
        rotationPaused={rotationPaused}
        markers={markers}
        colors={colors}
        diagnosticsRef={diagnosticsRef}
        gesture={gesture}
        selectedFlightIcao={selectedFlightIcao}
        selectedSatelliteId={selectedSatelliteId}
        selectedLaunchId={selectedLaunchId}
        selectedCableId={selectedCableId}
        onSelectFlight={onSelectFlight}
        onSelectSatellite={onSelectSatellite}
        onSelectLaunch={onSelectLaunch}
        onSelectCable={onSelectCable}
        onHoverFlight={onHoverFlight}
        onReticleLabel={onReticleLabel}
        onReady={onReady}
      />
      <OrbitRing visible={mode === "landing"} reducedMotion={tier.reducedMotion} />
      <CameraRig
        mode={mode}
        instant={tier.reducedMotion}
        interacting={interacting}
        gesture={gesture}
        spinRef={spinRef}
        focusCommand={focusCommand}
        getSelectedLocalPosition={getSelectedLocalPosition}
        onFocusRelease={onFocusRelease}
        cameraAnchorRef={cameraAnchorRef}
      />
    </Canvas>
  );
}
