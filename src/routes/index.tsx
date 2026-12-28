import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useRef, useState } from "react";

import type { CameraFocusCommand } from "@/components/earth/CameraRig";
import { EarthScene } from "@/components/earth/EarthScene";
import type { HoveredFlight } from "@/components/earth/holo/LiveAircraftLayer";
import { CornerBrackets } from "@/components/hud/CornerBrackets";
import { ExplorationOverlay } from "@/components/hud/ExplorationOverlay";
import { LandingOverlay } from "@/components/hud/LandingOverlay";
import { APP_VERSION } from "@/lib/earth-config";
import type { ExperienceMode } from "@/lib/earth-config";
import { useLiveFlights } from "@/lib/flights/useLiveFlights";
import { createGestureInput } from "@/lib/gestures/gesture-input";
import { usePwaState } from "@/lib/pwa";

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
  const [flightsEnabled, setFlightsEnabled] = useState(false);
  const [selectedFlightIcao, setSelectedFlightIcao] = useState<string | null>(null);
  const [hoveredFlight, setHoveredFlight] = useState<HoveredFlight | null>(null);
  const [focusCommand, setFocusCommand] = useState<CameraFocusCommand | null>(null);
  const [reticleLabel, setReticleLabel] = useState<string | null>(null);
  const focusSeqRef = useRef(0);
  const cameraAnchorRef = useRef({ lat: 48, lng: 8 });
  const pwa = usePwaState();

  const flights = useLiveFlights({
    enabled: mode === "exploring" && flightsEnabled,
    isOnline: pwa.isOnline,
    cameraAnchorRef,
  });

  const handleReady = useCallback((): void => {
    setReady(true);
  }, []);

  const handleToggleFlights = useCallback((): void => {
    setFlightsEnabled((prev) => {
      if (prev) {
        setSelectedFlightIcao(null);
        setHoveredFlight(null);
        setFocusCommand(null);
        setReticleLabel(null);
      }
      return !prev;
    });
  }, []);

  const handleSelectFlight = useCallback((icao24: string | null): void => {
    setSelectedFlightIcao(icao24);
    if (icao24 === null) {
      setFocusCommand(null);
      return;
    }
    focusSeqRef.current += 1;
    setFocusCommand({ icao24, mode: "focus", seq: focusSeqRef.current });
  }, []);

  const handleFocusFlight = useCallback((): void => {
    if (selectedFlightIcao === null) {
      return;
    }
    focusSeqRef.current += 1;
    setFocusCommand({ icao24: selectedFlightIcao, mode: "focus", seq: focusSeqRef.current });
  }, [selectedFlightIcao]);

  const handleToggleFollowFlight = useCallback((): void => {
    if (selectedFlightIcao === null) {
      return;
    }
    setFocusCommand((prev) => {
      if (prev !== null && prev.mode === "follow" && prev.icao24 === selectedFlightIcao) {
        return null;
      }
      focusSeqRef.current += 1;
      return { icao24: selectedFlightIcao, mode: "follow", seq: focusSeqRef.current };
    });
  }, [selectedFlightIcao]);

  const handleFocusRelease = useCallback((): void => {
    setFocusCommand(null);
  }, []);

  const handleCloseFlight = useCallback((): void => {
    setSelectedFlightIcao(null);
    setFocusCommand(null);
  }, []);

  const handleExit = useCallback((): void => {
    setMode("landing");
    setSelectedFlightIcao(null);
    setHoveredFlight(null);
    setFocusCommand(null);
    setReticleLabel(null);
  }, []);

  const followingFlight =
    focusCommand !== null &&
    focusCommand.mode === "follow" &&
    focusCommand.icao24 === selectedFlightIcao;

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
        selectedFlightIcao={selectedFlightIcao}
        focusCommand={focusCommand}
        onSelectFlight={handleSelectFlight}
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
          flights={flights}
          onToggleFlights={handleToggleFlights}
          selectedFlightIcao={selectedFlightIcao}
          hoveredFlight={hoveredFlight}
          followingFlight={followingFlight}
          reticleLabel={reticleLabel}
          onFocusFlight={handleFocusFlight}
          onToggleFollowFlight={handleToggleFollowFlight}
          onCloseFlight={handleCloseFlight}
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
