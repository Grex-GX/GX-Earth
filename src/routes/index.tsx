import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useRef, useState } from "react";

import type { CameraFocusCommand } from "@/components/earth/CameraRig";
import { EarthScene } from "@/components/earth/EarthScene";
import type { HoveredFlight } from "@/components/earth/holo/LiveAircraftLayer";
import { CornerBrackets } from "@/components/hud/CornerBrackets";
import { ExplorationOverlay } from "@/components/hud/ExplorationOverlay";
import { LandingOverlay } from "@/components/hud/LandingOverlay";
import { useSubmarineCables } from "@/lib/cables/useSubmarineCables";
import type { DataMode } from "@/lib/data-mode";
import { createSceneDiagnostics } from "@/lib/diagnostics/scene-diagnostics";
import { APP_VERSION } from "@/lib/earth-config";
import type { ExperienceMode } from "@/lib/earth-config";
import { useLiveFlights } from "@/lib/flights/useLiveFlights";
import { latLngToLocal } from "@/lib/geo/coordinates";
import { createGestureInput } from "@/lib/gestures/gesture-input";
import { usePwaState } from "@/lib/pwa";
import { computeRocketFlightState } from "@/lib/rockets/trajectory";
import { useLiveLaunches } from "@/lib/rockets/useLiveLaunches";
import { useLiveSatellites } from "@/lib/satellites/useLiveSatellites";
import { useAppSettings } from "@/lib/settings/config-store";

// WebGL is browser-only, so this page renders on the client.
export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "GX EARTH — Explore Earth" },
      {
        name: "description",
        content: "Explore a rotating 3D Earth in a futuristic planetary exploration interface.",
      },
      { property: "og:title", content: "GX EARTH — Explore Earth" },
      {
        property: "og:description",
        content: "Explore a rotating 3D Earth in a futuristic planetary exploration interface.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const [mode, setMode] = useState<ExperienceMode>("landing");
  const [ready, setReady] = useState(false);
  const [gesture] = useState(createGestureInput);
  const settingsController = useAppSettings();
  const { settings } = settingsController;
  const dataMode = settings.dataMode;
  const flightsEnabled = settings.layers.aircraft;
  const satellitesEnabled = settings.layers.satellites;
  const rocketsEnabled = settings.layers.rockets;
  const cablesEnabled = settings.layers.cables;
  const [selectedFlightIcao, setSelectedFlightIcao] = useState<string | null>(null);
  const [selectedSatelliteId, setSelectedSatelliteId] = useState<string | null>(null);
  const [selectedLaunchId, setSelectedLaunchId] = useState<string | null>(null);
  const [selectedCableId, setSelectedCableId] = useState<string | null>(null);
  const [hoveredFlight, setHoveredFlight] = useState<HoveredFlight | null>(null);
  const [focusCommand, setFocusCommand] = useState<CameraFocusCommand | null>(null);
  const [reticleLabel, setReticleLabel] = useState<string | null>(null);
  const focusSeqRef = useRef(0);
  const cameraAnchorRef = useRef({ lat: 48, lng: 8 });
  const diagnosticsRef = useRef(createSceneDiagnostics());
  const pwa = usePwaState();

  const flights = useLiveFlights({
    enabled: mode === "exploring" && flightsEnabled,
    dataMode,
    isOnline: pwa.isOnline,
    demoCount: settings.demo.aircraftCount,
    cameraAnchorRef,
  });

  const satellites = useLiveSatellites({
    enabled: mode === "exploring" && satellitesEnabled,
    dataMode,
    isOnline: pwa.isOnline,
    demoCount: settings.demo.satelliteCount,
  });

  const launches = useLiveLaunches({
    enabled: mode === "exploring" && rocketsEnabled,
    dataMode,
    isOnline: pwa.isOnline,
    demoCount: settings.demo.rocketCount,
  });

  const cables = useSubmarineCables({
    enabled: mode === "exploring" && cablesEnabled,
    dataMode,
    demoCount: settings.demo.cableCount,
  });

  const makeFlightFocus = useCallback(
    (icao24: string, focusMode: "focus" | "follow"): CameraFocusCommand => {
      focusSeqRef.current += 1;
      return {
        entityId: `flight:${icao24}`,
        getLocalPosition: () => {
          const idx = flights.store.getIndexByIcao(icao24);
          if (idx < 0 || idx >= flights.store.visibleCount) {
            return null;
          }
          return [
            flights.store.posX[idx] ?? 0,
            flights.store.posY[idx] ?? 0,
            flights.store.posZ[idx] ?? 0,
          ];
        },
        mode: focusMode,
        seq: focusSeqRef.current,
      };
    },
    [flights.store],
  );

  const makeSatelliteFocus = useCallback(
    (noradId: string, focusMode: "focus" | "follow"): CameraFocusCommand => {
      focusSeqRef.current += 1;
      const live = satellites.store.getLiveById(noradId);
      const targetDistance =
        live === null ? 2.15 : Math.min(2.75, Math.max(1.76, live.shellRadius + 0.72));
      return {
        entityId: `sat:${noradId}`,
        getLocalPosition: () => satellites.store.getLocalPositionById(noradId),
        mode: focusMode,
        distance: targetDistance,
        seq: focusSeqRef.current,
      };
    },
    [satellites.store],
  );

  const makeLaunchFocus = useCallback(
    (launchId: string, focusMode: "focus" | "follow"): CameraFocusCommand => {
      focusSeqRef.current += 1;
      return {
        entityId: `launch:${launchId}`,
        getLocalPosition: () => {
          const item = launches.launches.find((l) => l.id === launchId);
          if (item === undefined) {
            return null;
          }
          return computeRocketFlightState(item, Date.now()).localPosition;
        },
        mode: focusMode,
        distance: 1.85,
        seq: focusSeqRef.current,
      };
    },
    [launches.launches],
  );

  const makeCableFocus = useCallback(
    (cableId: string): CameraFocusCommand => {
      focusSeqRef.current += 1;
      return {
        entityId: `cable:${cableId}`,
        getLocalPosition: () => {
          const item = cables.built.find((c) => c.cable.id === cableId);
          return item === undefined ? null : item.midpoint;
        },
        mode: "focus",
        distance: 2.15,
        seq: focusSeqRef.current,
      };
    },
    [cables.built],
  );

  const handleChangeDataMode = useCallback(
    (nextMode: DataMode): void => {
      settingsController.setDataMode(nextMode);
      setSelectedFlightIcao(null);
      setSelectedSatelliteId(null);
      setSelectedLaunchId(null);
      setSelectedCableId(null);
      setHoveredFlight(null);
      setFocusCommand(null);
      setReticleLabel(null);
    },
    [settingsController],
  );

  const handleReady = useCallback((): void => {
    setReady(true);
  }, []);

  const handleToggleFlights = useCallback((): void => {
    if (flightsEnabled) {
      setSelectedFlightIcao(null);
      setHoveredFlight(null);
      setFocusCommand(null);
      setReticleLabel(null);
    }
    settingsController.toggleLayer("aircraft");
  }, [flightsEnabled, settingsController]);

  const handleToggleSatellites = useCallback((): void => {
    if (satellitesEnabled) {
      setSelectedSatelliteId(null);
      setFocusCommand(null);
    }
    settingsController.toggleLayer("satellites");
  }, [satellitesEnabled, settingsController]);

  const handleToggleLaunches = useCallback((): void => {
    if (rocketsEnabled) {
      setSelectedLaunchId(null);
      setFocusCommand(null);
    }
    settingsController.toggleLayer("rockets");
  }, [rocketsEnabled, settingsController]);

  const handleToggleCables = useCallback((): void => {
    if (cablesEnabled) {
      setSelectedCableId(null);
      setFocusCommand(null);
    }
    settingsController.toggleLayer("cables");
  }, [cablesEnabled, settingsController]);

  const handleEnableAllLayers = useCallback((): void => {
    settingsController.setAllDataLayers(true);
  }, [settingsController]);

  const handleDisableAllLayers = useCallback((): void => {
    setSelectedFlightIcao(null);
    setSelectedSatelliteId(null);
    setSelectedLaunchId(null);
    setSelectedCableId(null);
    setHoveredFlight(null);
    setFocusCommand(null);
    setReticleLabel(null);
    settingsController.setAllDataLayers(false);
  }, [settingsController]);

  const handleFocusGeoPoint = useCallback((lat: number, lng: number, distance = 1.85): void => {
    focusSeqRef.current += 1;
    const localPoint = latLngToLocal(lat, lng, 1.004);
    setFocusCommand({
      entityId: `geo:${lat.toFixed(2)},${lng.toFixed(2)}`,
      getLocalPosition: () => localPoint,
      mode: "focus",
      distance,
      seq: focusSeqRef.current,
    });
  }, []);

  const handleSelectFlight = useCallback(
    (icao24: string | null): void => {
      setSelectedFlightIcao(icao24);
      if (icao24 !== null) {
        setSelectedSatelliteId(null);
        setSelectedLaunchId(null);
        setSelectedCableId(null);
        setFocusCommand(makeFlightFocus(icao24, "focus"));
        return;
      }
      setFocusCommand(null);
    },
    [makeFlightFocus],
  );

  const handleSelectSatellite = useCallback(
    (noradId: string | null): void => {
      setSelectedSatelliteId(noradId);
      if (noradId !== null) {
        setSelectedFlightIcao(null);
        setSelectedLaunchId(null);
        setSelectedCableId(null);
        setFocusCommand(makeSatelliteFocus(noradId, "focus"));
        return;
      }
      setFocusCommand(null);
    },
    [makeSatelliteFocus],
  );

  const handleSelectLaunch = useCallback(
    (launchId: string | null): void => {
      setSelectedLaunchId(launchId);
      if (launchId !== null) {
        setSelectedFlightIcao(null);
        setSelectedSatelliteId(null);
        setSelectedCableId(null);
        setFocusCommand(makeLaunchFocus(launchId, "focus"));
        return;
      }
      setFocusCommand(null);
    },
    [makeLaunchFocus],
  );

  const handleSelectCable = useCallback(
    (cableId: string | null): void => {
      setSelectedCableId(cableId);
      if (cableId !== null) {
        setSelectedFlightIcao(null);
        setSelectedSatelliteId(null);
        setSelectedLaunchId(null);
        setFocusCommand(makeCableFocus(cableId));
        return;
      }
      setFocusCommand(null);
    },
    [makeCableFocus],
  );

  const handleFocusEntity = useCallback((): void => {
    if (selectedFlightIcao !== null) {
      setFocusCommand(makeFlightFocus(selectedFlightIcao, "focus"));
      return;
    }
    if (selectedSatelliteId !== null) {
      setFocusCommand(makeSatelliteFocus(selectedSatelliteId, "focus"));
      return;
    }
    if (selectedLaunchId !== null) {
      setFocusCommand(makeLaunchFocus(selectedLaunchId, "focus"));
      return;
    }
    if (selectedCableId !== null) {
      setFocusCommand(makeCableFocus(selectedCableId));
    }
  }, [
    selectedFlightIcao,
    selectedSatelliteId,
    selectedLaunchId,
    selectedCableId,
    makeFlightFocus,
    makeSatelliteFocus,
    makeLaunchFocus,
    makeCableFocus,
  ]);

  const handleToggleFollowEntity = useCallback((): void => {
    if (selectedFlightIcao !== null) {
      const targetKey = `flight:${selectedFlightIcao}`;
      setFocusCommand((prev) => {
        if (prev !== null && prev.mode === "follow" && prev.entityId === targetKey) {
          return null;
        }
        return makeFlightFocus(selectedFlightIcao, "follow");
      });
      return;
    }
    if (selectedSatelliteId !== null) {
      const targetKey = `sat:${selectedSatelliteId}`;
      setFocusCommand((prev) => {
        if (prev !== null && prev.mode === "follow" && prev.entityId === targetKey) {
          return null;
        }
        return makeSatelliteFocus(selectedSatelliteId, "follow");
      });
      return;
    }
    if (selectedLaunchId !== null) {
      const targetKey = `launch:${selectedLaunchId}`;
      setFocusCommand((prev) => {
        if (prev !== null && prev.mode === "follow" && prev.entityId === targetKey) {
          return null;
        }
        return makeLaunchFocus(selectedLaunchId, "follow");
      });
    }
  }, [
    selectedFlightIcao,
    selectedSatelliteId,
    selectedLaunchId,
    makeFlightFocus,
    makeSatelliteFocus,
    makeLaunchFocus,
  ]);

  const handleFocusRelease = useCallback((): void => {
    setFocusCommand(null);
  }, []);

  const handleCloseEntity = useCallback((): void => {
    setSelectedFlightIcao(null);
    setSelectedSatelliteId(null);
    setSelectedLaunchId(null);
    setSelectedCableId(null);
    setFocusCommand(null);
  }, []);

  const handleExit = useCallback((): void => {
    setMode("landing");
    setSelectedFlightIcao(null);
    setSelectedSatelliteId(null);
    setSelectedLaunchId(null);
    setSelectedCableId(null);
    setHoveredFlight(null);
    setFocusCommand(null);
    setReticleLabel(null);
  }, []);

  let activeEntityKey: string | null = null;
  if (selectedFlightIcao !== null) {
    activeEntityKey = `flight:${selectedFlightIcao}`;
  } else if (selectedSatelliteId !== null) {
    activeEntityKey = `sat:${selectedSatelliteId}`;
  } else if (selectedLaunchId !== null) {
    activeEntityKey = `launch:${selectedLaunchId}`;
  } else if (selectedCableId !== null) {
    activeEntityKey = `cable:${selectedCableId}`;
  }
  const followingEntity =
    activeEntityKey !== null &&
    focusCommand !== null &&
    focusCommand.mode === "follow" &&
    focusCommand.entityId === activeEntityKey;

  return (
    <main
      className="relative h-dvh w-full touch-none select-none overflow-hidden bg-space text-foreground"
      data-scene-ready={ready ? "true" : undefined}
    >
      <EarthScene
        mode={mode}
        gesture={gesture}
        flightsEnabled={flightsEnabled}
        flightStore={flights.store}
        satellitesEnabled={satellitesEnabled}
        satelliteStore={satellites.store}
        rocketsEnabled={rocketsEnabled}
        launches={launches.launches}
        cablesEnabled={cablesEnabled}
        builtCables={cables.built}
        cityLightsVisible={settings.layers.cityLights}
        bordersVisible={settings.layers.borders}
        trajectoriesVisible={settings.layers.trajectories}
        lighting={settings.lighting}
        transparency={settings.transparency}
        rotation={settings.rotation}
        rotationPaused={settingsController.rotationPaused}
        markers={settings.markers}
        colors={settings.colors}
        diagnosticsRef={diagnosticsRef}
        selectedFlightIcao={selectedFlightIcao}
        selectedSatelliteId={selectedSatelliteId}
        selectedLaunchId={selectedLaunchId}
        selectedCableId={selectedCableId}
        focusCommand={focusCommand}
        onSelectFlight={handleSelectFlight}
        onSelectSatellite={handleSelectSatellite}
        onSelectLaunch={handleSelectLaunch}
        onSelectCable={handleSelectCable}
        onHoverFlight={setHoveredFlight}
        onFocusRelease={handleFocusRelease}
        onReticleLabel={setReticleLabel}
        cameraAnchorRef={cameraAnchorRef}
        onReady={handleReady}
      />
      <div aria-hidden="true" className="vignette pointer-events-none absolute inset-0" />
      <CornerBrackets />
      {mode === "landing" ? (
        <LandingOverlay
          isOnline={pwa.isOnline}
          canInstall={pwa.canInstall}
          language={settings.language}
          onInstall={() => {
            void pwa.installApp();
          }}
          onEnter={() => {
            setMode("exploring");
          }}
        />
      ) : (
        <ExplorationOverlay
          gesture={gesture}
          settingsController={settingsController}
          diagnosticsRef={diagnosticsRef}
          onChangeDataMode={handleChangeDataMode}
          flights={flights}
          onToggleFlights={handleToggleFlights}
          satellites={satellites}
          onToggleSatellites={handleToggleSatellites}
          launches={launches}
          onToggleLaunches={handleToggleLaunches}
          cables={cables}
          onToggleCables={handleToggleCables}
          onEnableAllLayers={handleEnableAllLayers}
          onDisableAllLayers={handleDisableAllLayers}
          selectedFlightIcao={selectedFlightIcao}
          selectedSatelliteId={selectedSatelliteId}
          selectedLaunchId={selectedLaunchId}
          selectedCableId={selectedCableId}
          hoveredFlight={hoveredFlight}
          followingEntity={followingEntity}
          reticleLabel={reticleLabel}
          onFocusEntity={handleFocusEntity}
          onFocusGeoPoint={handleFocusGeoPoint}
          onToggleFollowEntity={handleToggleFollowEntity}
          onCloseEntity={handleCloseEntity}
          isOnline={pwa.isOnline}
          onExit={handleExit}
        />
      )}
      <span
        data-testid="app-version"
        translate="no"
        className="notranslate pointer-events-none fixed bottom-[max(0.15rem,env(safe-area-inset-bottom))] right-[max(0.75rem,env(safe-area-inset-right))] z-10 font-mono text-[0.56rem] tracking-[0.18em] text-foreground/35 desktop:bottom-[max(0.45rem,env(safe-area-inset-bottom))] landscape-phone:bottom-[max(0.35rem,env(safe-area-inset-bottom))]"
      >
        {APP_VERSION}
      </span>
    </main>
  );
}
