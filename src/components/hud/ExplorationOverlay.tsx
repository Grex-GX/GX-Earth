import { ArrowLeft, GripHorizontal, Terminal } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { ReactElement } from "react";

import type { HoveredFlight } from "@/components/earth/holo/LiveAircraftLayer";
import { GesturePanel } from "@/components/gesture/GesturePanel";
import type { SubmarineCablesController } from "@/lib/cables/useSubmarineCables";
import type { DataMode } from "@/lib/data-mode";
import { computeNetworkLatencyMs } from "@/lib/diagnostics/scene-diagnostics";
import type { SceneDiagnosticsRef } from "@/lib/diagnostics/scene-diagnostics";
import type { LiveFlightsController } from "@/lib/flights/useLiveFlights";
import type { GestureInput } from "@/lib/gestures/gesture-input";
import {
  bringPanelToFront,
  computePanelZIndex,
  DEFAULT_PANEL_Z_ORDER,
  findTopmostOpenPanel,
} from "@/lib/hud/panel-state";
import { getTranslations } from "@/lib/i18n/translations";
import type { LiveLaunchesController } from "@/lib/rockets/useLiveLaunches";
import type { LiveSatellitesController } from "@/lib/satellites/useLiveSatellites";
import type { AppSettingsController, PanelId } from "@/lib/settings/config-store";
import { CableEntityCard } from "./CableEntityCard";
import { DeveloperPanel, DeveloperTelemetryStrip } from "./DeveloperPanel";
import { DraggablePanel } from "./DraggablePanel";
import { FlightEntityCard } from "./FlightEntityCard";
import { LayersDrawer } from "./LayersDrawer";
import { Logo } from "./Logo";
import { RocketEntityCard } from "./RocketEntityCard";
import { SatelliteEntityCard } from "./SatelliteEntityCard";
import { SettingsDrawer } from "./SettingsDrawer";
import { StatusDot } from "./StatusDot";

function hasStringTagName(
  target: EventTarget,
): target is EventTarget & { tagName: string; isContentEditable?: boolean } {
  return "tagName" in target && typeof target.tagName === "string";
}

function isTypingElement(target: EventTarget | null): boolean {
  if (target === null || !hasStringTagName(target)) {
    return false;
  }
  const tag = target.tagName.toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  return target.isContentEditable === true;
}

export function ExplorationOverlay({
  onExit,
  gesture,
  settingsController,
  diagnosticsRef,
  onChangeDataMode,
  flights,
  onToggleFlights,
  satellites,
  onToggleSatellites,
  launches,
  onToggleLaunches,
  cables,
  onToggleCables,
  onEnableAllLayers,
  onDisableAllLayers,
  selectedFlightIcao,
  selectedSatelliteId,
  selectedLaunchId,
  selectedCableId,
  hoveredFlight,
  followingEntity,
  reticleLabel,
  onFocusEntity,
  onFocusGeoPoint,
  onToggleFollowEntity,
  onCloseEntity,
  isOnline = true,
}: {
  onExit: () => void;
  gesture: GestureInput;
  settingsController: AppSettingsController;
  diagnosticsRef: SceneDiagnosticsRef;
  onChangeDataMode: (mode: DataMode) => void;
  flights: LiveFlightsController;
  onToggleFlights: () => void;
  satellites: LiveSatellitesController;
  onToggleSatellites: () => void;
  launches: LiveLaunchesController;
  onToggleLaunches: () => void;
  cables: SubmarineCablesController;
  onToggleCables: () => void;
  onEnableAllLayers: () => void;
  onDisableAllLayers: () => void;
  selectedFlightIcao: string | null;
  selectedSatelliteId: string | null;
  selectedLaunchId: string | null;
  selectedCableId: string | null;
  hoveredFlight: HoveredFlight | null;
  followingEntity: boolean;
  reticleLabel: string | null;
  onFocusEntity: () => void;
  onFocusGeoPoint: (lat: number, lng: number, distance?: number) => void;
  onToggleFollowEntity: () => void;
  onCloseEntity: () => void;
  isOnline?: boolean;
}): ReactElement {
  const [layersOpen, setLayersOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [developerOpen, setDeveloperOpen] = useState(false);
  const [gestureOpen, setGestureOpen] = useState(false);
  const [panelOrder, setPanelOrder] = useState<Array<PanelId>>(() => [...DEFAULT_PANEL_Z_ORDER]);
  const { settings, setPanelOffset } = settingsController;
  const t = getTranslations(settings.language);
  const dataMode = settings.dataMode;
  const trajectoriesVisible = settings.layers.trajectories;
  const shortcutsEnabled = settings.preferences.interface.enableShortcuts;
  const tooltipsEnabled = settings.preferences.interface.showHoverTooltips;
  const reticleEnabled = settings.preferences.handTracking.showReticle;
  const hasSelectedEntity =
    selectedFlightIcao !== null ||
    selectedSatelliteId !== null ||
    selectedLaunchId !== null ||
    selectedCableId !== null;
  const networkLatencyMs = computeNetworkLatencyMs({
    dataMode,
    isOnline,
    providers: [
      {
        enabled: flights.enabled,
        responseTimeMs: flights.responseTimeMs,
        observedAtMs: flights.observedAtMs,
      },
      {
        enabled: satellites.enabled,
        responseTimeMs: satellites.responseTimeMs,
        observedAtMs: satellites.observedAtMs,
      },
      {
        enabled: launches.enabled,
        responseTimeMs: launches.responseTimeMs,
        observedAtMs: launches.observedAtMs,
      },
    ],
  });

  const focusPanel = useCallback((panelId: PanelId): void => {
    setPanelOrder((prev) => bringPanelToFront(prev, panelId));
  }, []);

  const handleToggleLayers = useCallback((): void => {
    setLayersOpen((prev) => {
      const next = !prev;
      if (next) {
        focusPanel("layers");
      }
      return next;
    });
  }, [focusPanel]);

  const handleToggleSettings = useCallback((): void => {
    setSettingsOpen((prev) => {
      const next = !prev;
      if (next) {
        focusPanel("settings");
      }
      return next;
    });
  }, [focusPanel]);

  const handleToggleDeveloper = useCallback((): void => {
    setDeveloperOpen((prev) => {
      const next = !prev;
      if (next) {
        focusPanel("developer");
      }
      return next;
    });
  }, [focusPanel]);

  const handleToggleTrajectories = useCallback((): void => {
    settingsController.toggleLayer("trajectories");
  }, [settingsController]);

  const handleGestureOpenChange = useCallback(
    (open: boolean): void => {
      setGestureOpen(open);
      if (open) {
        focusPanel("gesture");
      }
    },
    [focusPanel],
  );

  // Desktop keyboard shortcuts: L (Layers), S/C (Settings), D (Developer), F (Focus), Shift+F (Follow), Esc.
  useEffect(() => {
    if (!shortcutsEnabled) {
      return () => {};
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTypingElement(event.target)) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "l") {
        event.preventDefault();
        handleToggleLayers();
        return;
      }
      if (key === "s" || key === "c") {
        event.preventDefault();
        handleToggleSettings();
        return;
      }
      if (key === "d" && settings.developer.enabled) {
        event.preventDefault();
        handleToggleDeveloper();
        return;
      }
      if (key === "f" && hasSelectedEntity) {
        event.preventDefault();
        if (event.shiftKey) {
          onToggleFollowEntity();
          return;
        }
        onFocusEntity();
        return;
      }
      if (key === "escape" && !hasSelectedEntity) {
        const topmost = findTopmostOpenPanel(panelOrder, {
          layers: layersOpen,
          settings: settingsOpen,
          developer: developerOpen,
          gesture: false,
        });
        if (topmost === null) {
          return;
        }
        event.preventDefault();
        if (topmost === "layers") {
          setLayersOpen(false);
        } else if (topmost === "settings") {
          setSettingsOpen(false);
        } else if (topmost === "developer") {
          setDeveloperOpen(false);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [
    shortcutsEnabled,
    settings.developer.enabled,
    hasSelectedEntity,
    panelOrder,
    layersOpen,
    settingsOpen,
    developerOpen,
    handleToggleLayers,
    handleToggleSettings,
    handleToggleDeveloper,
    onFocusEntity,
    onToggleFollowEntity,
  ]);

  const showLandscapeCard = hasSelectedEntity && !layersOpen && !settingsOpen;

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col px-4 pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.25rem))] pt-[max(1rem,env(safe-area-inset-top))] duration-700 animate-in fade-in desktop:block desktop:p-0 landscape-phone:block landscape-phone:p-0">
      {/* Brand: centered on mobile portrait; top-left on desktop and mobile landscape */}
      <header className="flex flex-col items-center gap-2 desktop:contents landscape-phone:absolute landscape-phone:left-[max(1rem,env(safe-area-inset-left))] landscape-phone:top-[max(0.7rem,env(safe-area-inset-top))] landscape-phone:z-20 landscape-phone:flex-row landscape-phone:items-start">
        <div className="desktop:absolute desktop:left-10 desktop:top-8">
          <Logo align="start" compact className="hidden desktop:flex landscape-phone:flex" />
          <Logo align="center" compact className="desktop:hidden landscape-phone:hidden" />
        </div>
        {isOnline ? null : (
          <div className="desktop:hidden landscape-phone:hidden">
            <StatusDot label={t.landing.offlineCached} variant="offline" />
          </div>
        )}
        {/* Mobile portrait top command rail in clear sky above Earth */}
        <div className="z-20 mt-1 flex items-center justify-center gap-2 desktop:hidden landscape-phone:hidden">
          <LayersDrawer
            open={layersOpen}
            onToggleOpen={handleToggleLayers}
            dataMode={dataMode}
            onChangeDataMode={onChangeDataMode}
            demoSettings={settings.demo}
            language={settings.language}
            flights={flights}
            onToggleFlights={onToggleFlights}
            satellites={satellites}
            onToggleSatellites={onToggleSatellites}
            launches={launches}
            onToggleLaunches={onToggleLaunches}
            cables={cables}
            onToggleCables={onToggleCables}
            onEnableAllLayers={onEnableAllLayers}
            onDisableAllLayers={onDisableAllLayers}
            direction="down"
          />
        </div>
        {/* Mobile portrait compact entity bar when GesturePanel is expanded upward */}
        {selectedFlightIcao !== null && gestureOpen ? (
          <div className="z-20 mt-1 w-full max-w-[19.5rem] desktop:hidden landscape-phone:hidden">
            <FlightEntityCard
              selectedIcao={selectedFlightIcao}
              flights={flights}
              following={followingEntity}
              compactBar
              onFocus={onFocusEntity}
              onToggleFollow={onToggleFollowEntity}
              onClose={onCloseEntity}
            />
          </div>
        ) : null}
      </header>

      {/* Optional Developer HUD Telemetry Strip */}
      {settings.developer.enabled && settings.developer.showDiagnosticOverlay ? (
        <DeveloperTelemetryStrip
          diagnosticsRef={diagnosticsRef}
          controller={settingsController}
          networkLatencyMs={networkLatencyMs}
        />
      ) : null}

      {/* Desktop-only Liquid Glass hover tooltip when pointing at an aircraft */}
      {!tooltipsEnabled || hoveredFlight === null ? null : (
        <div
          aria-hidden="true"
          data-testid="flight-hover-tooltip"
          style={{
            left: `${String(Math.min(hoveredFlight.x + 14, Math.max(16, window.innerWidth - 180)))}px`,
            top: `${String(Math.min(hoveredFlight.y + 14, Math.max(16, window.innerHeight - 48)))}px`,
          }}
          className="hud-pill pointer-events-none fixed z-30 hidden items-center gap-2 rounded-full px-2.5 py-1 desktop:flex"
        >
          <span className="size-1.5 rounded-full bg-hud" />
          <span translate="no" className="notranslate font-display text-[0.62rem] tracking-[0.14em] text-foreground">
            {hoveredFlight.label}
          </span>
          <span translate="no" className="notranslate font-mono text-[0.58rem] text-hud">
            {hoveredFlight.altitudeText}
          </span>
        </div>
      )}

      {/* Subtle center aim reticle shown ONLY when hand tracking locks onto a live aircraft */}
      {reticleEnabled && flights.enabled && reticleLabel !== null ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed left-1/2 top-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5"
        >
          <div className="relative size-7">
            <span className="absolute left-0 top-0 size-2 border-l border-t border-hud" />
            <span className="absolute right-0 top-0 size-2 border-r border-t border-hud" />
            <span className="absolute bottom-0 left-0 size-2 border-b border-l border-hud" />
            <span className="absolute bottom-0 right-0 size-2 border-b border-r border-hud" />
          </div>
          <span
            translate="no"
            className="notranslate hud-pill rounded-full px-2 py-0.5 font-mono text-[0.55rem] tracking-widest text-hud"
          >
            {reticleLabel}
          </span>
        </div>
      ) : null}

      {/* Single GesturePanel instance (survives portrait <-> landscape rotation) */}
      <div className="absolute bottom-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.25rem))] right-4 z-20 desktop:bottom-auto desktop:right-10 desktop:top-8 landscape-phone:bottom-auto landscape-phone:right-[max(1rem,env(safe-area-inset-right))] landscape-phone:top-[max(0.7rem,env(safe-area-inset-top))]">
        <GesturePanel
          input={gesture}
          onOpenChange={handleGestureOpenChange}
          defaultOpen={settings.preferences.handTracking.autoExpandPanel}
          language={settings.language}
          panelOffset={settings.panelLayout.gesture}
          panelZIndex={computePanelZIndex(panelOrder, "gesture")}
          onFocusPanel={focusPanel}
          onPanelOffsetChange={setPanelOffset}
          diagnosticsRef={diagnosticsRef}
        />
      </div>

      {/* Desktop Draggable Entity Card container (bottom-right default) */}
      {hasSelectedEntity ? (
        <DraggablePanel
          panelId="entity"
          offset={settings.panelLayout.entity}
          zIndex={computePanelZIndex(panelOrder, "entity")}
          onFocus={focusPanel}
          onOffsetChange={setPanelOffset}
          className="hidden desktop:fixed desktop:bottom-8 desktop:right-10 desktop:z-20 desktop:block"
        >
          <div className="pointer-events-auto">
            <div
              data-drag-handle="true"
              title={t.nav.dragPanel}
              className="mb-1 flex cursor-grab justify-center active:cursor-grabbing"
            >
              <span className="inline-flex items-center gap-1 rounded-full border border-hud/20 bg-space/70 px-2 py-0.5 text-hud/60 hover:text-hud">
                <GripHorizontal className="size-3" />
              </span>
            </div>
            {selectedFlightIcao === null ? null : (
              <FlightEntityCard
                selectedIcao={selectedFlightIcao}
                flights={flights}
                following={followingEntity}
                compactBar={false}
                trajectoriesVisible={trajectoriesVisible}
                onToggleTrajectories={handleToggleTrajectories}
                onFocus={onFocusEntity}
                onToggleFollow={onToggleFollowEntity}
                onClose={onCloseEntity}
              />
            )}
            {selectedSatelliteId === null ? null : (
              <SatelliteEntityCard
                selectedId={selectedSatelliteId}
                satellites={satellites}
                following={followingEntity}
                trajectoriesVisible={trajectoriesVisible}
                onToggleTrajectories={handleToggleTrajectories}
                onFocus={onFocusEntity}
                onToggleFollow={onToggleFollowEntity}
                onClose={onCloseEntity}
              />
            )}
            {selectedLaunchId === null ? null : (
              <RocketEntityCard
                selectedId={selectedLaunchId}
                launches={launches}
                following={followingEntity}
                onFocusPad={(lat, lng) => {
                  onFocusGeoPoint(lat, lng, 1.8);
                }}
                onToggleFollow={onToggleFollowEntity}
                onClose={onCloseEntity}
              />
            )}
            {selectedCableId === null ? null : (
              <CableEntityCard
                selectedId={selectedCableId}
                cables={cables}
                onFocusCorridor={onFocusEntity}
                onFocusStation={(lat, lng) => {
                  onFocusGeoPoint(lat, lng, 1.85);
                }}
                onClose={onCloseEntity}
              />
            )}
          </div>
        </DraggablePanel>
      ) : null}

      {/* Mobile Portrait & Landscape Entity Cards (preserved untouched for mobile ergonomics) */}
      {selectedFlightIcao === null ? null : (
        <>
          {gestureOpen ? null : (
            <div className="fixed inset-x-4 bottom-[max(4.75rem,calc(env(safe-area-inset-bottom)+3.75rem))] z-20 flex justify-center desktop:hidden landscape-phone:hidden">
              <FlightEntityCard
                selectedIcao={selectedFlightIcao}
                flights={flights}
                following={followingEntity}
                compactBar={false}
                onFocus={onFocusEntity}
                onToggleFollow={onToggleFollowEntity}
                onClose={onCloseEntity}
              />
            </div>
          )}
          {showLandscapeCard ? (
            <div className="hidden landscape-phone:fixed landscape-phone:left-[max(1rem,env(safe-area-inset-left))] landscape-phone:top-12 landscape-phone:z-20 landscape-phone:block">
              <FlightEntityCard
                selectedIcao={selectedFlightIcao}
                flights={flights}
                following={followingEntity}
                compactBar={false}
                onFocus={onFocusEntity}
                onToggleFollow={onToggleFollowEntity}
                onClose={onCloseEntity}
              />
            </div>
          ) : null}
        </>
      )}

      {selectedSatelliteId === null ? null : (
        <>
          {gestureOpen ? null : (
            <div className="fixed inset-x-4 bottom-[max(4.75rem,calc(env(safe-area-inset-bottom)+3.75rem))] z-20 flex justify-center desktop:hidden landscape-phone:hidden">
              <SatelliteEntityCard
                selectedId={selectedSatelliteId}
                satellites={satellites}
                following={followingEntity}
                onFocus={onFocusEntity}
                onToggleFollow={onToggleFollowEntity}
                onClose={onCloseEntity}
              />
            </div>
          )}
          {showLandscapeCard ? (
            <div className="hidden landscape-phone:fixed landscape-phone:left-[max(1rem,env(safe-area-inset-left))] landscape-phone:top-12 landscape-phone:z-20 landscape-phone:block">
              <SatelliteEntityCard
                selectedId={selectedSatelliteId}
                satellites={satellites}
                following={followingEntity}
                onFocus={onFocusEntity}
                onToggleFollow={onToggleFollowEntity}
                onClose={onCloseEntity}
              />
            </div>
          ) : null}
        </>
      )}

      {/* Developer Mode Panel (Desktop, draggable, shown only when enabled) */}
      <DeveloperPanel
        open={developerOpen}
        onClose={() => {
          setDeveloperOpen(false);
        }}
        controller={settingsController}
        diagnosticsRef={diagnosticsRef}
        networkLatencyMs={networkLatencyMs}
        panelZIndex={computePanelZIndex(panelOrder, "developer")}
        onFocusPanel={focusPanel}
        flights={flights}
        satellites={satellites}
        launches={launches}
        cables={cables}
      />

      {/* Bottom-left navigation control + Desktop/Landscape Layers, Settings & Dev triggers */}
      <div className="mt-auto flex items-center gap-2.5 desktop:absolute desktop:bottom-8 desktop:left-10 landscape-phone:absolute landscape-phone:bottom-[max(0.75rem,env(safe-area-inset-bottom))] landscape-phone:left-[max(1rem,env(safe-area-inset-left))]">
        <button
          type="button"
          onClick={onExit}
          className="hud-label hud-pill pointer-events-auto flex h-9 shrink-0 items-center justify-center gap-2 rounded-full px-3.5 text-[0.6rem] text-foreground/90 transition-all duration-200 hover:border-hud/60 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud desktop:h-10 desktop:gap-2.5 desktop:px-4 desktop:text-[0.65rem] landscape-phone:h-8 landscape-phone:px-3.5"
        >
          <ArrowLeft className="size-3.5 text-hud" />
          {t.nav.exit}
        </button>
        <div className="hidden desktop:flex desktop:items-center desktop:gap-2.5 landscape-phone:block">
          <LayersDrawer
            open={layersOpen}
            onToggleOpen={handleToggleLayers}
            dataMode={dataMode}
            onChangeDataMode={onChangeDataMode}
            demoSettings={settings.demo}
            language={settings.language}
            panelOffset={settings.panelLayout.layers}
            panelZIndex={computePanelZIndex(panelOrder, "layers")}
            onFocusPanel={focusPanel}
            onPanelOffsetChange={setPanelOffset}
            flights={flights}
            onToggleFlights={onToggleFlights}
            satellites={satellites}
            onToggleSatellites={onToggleSatellites}
            launches={launches}
            onToggleLaunches={onToggleLaunches}
            cables={cables}
            onToggleCables={onToggleCables}
            onEnableAllLayers={onEnableAllLayers}
            onDisableAllLayers={onDisableAllLayers}
            direction="up"
          />
          <div className="hidden desktop:block">
            <SettingsDrawer
              open={settingsOpen}
              onToggleOpen={handleToggleSettings}
              controller={settingsController}
              panelZIndex={computePanelZIndex(panelOrder, "settings")}
              onFocusPanel={focusPanel}
              sideBySideWithLayers={layersOpen}
              direction="up"
            />
          </div>
          {settings.developer.enabled ? (
            <button
              type="button"
              data-testid="developer-toggle-pill"
              aria-expanded={developerOpen}
              onClick={handleToggleDeveloper}
              className={`hud-label hud-pill pointer-events-auto hidden h-10 items-center gap-1.5 rounded-full px-3.5 text-[0.62rem] transition-all hover:border-amber-300/60 hover:text-amber-200 desktop:flex ${
                developerOpen ? "border-amber-300/55 text-amber-200" : "text-foreground/85"
              }`}
            >
              <Terminal className="size-3.5 text-amber-300" />
              <span>{t.nav.developer}</span>
            </button>
          ) : null}
        </div>
        {isOnline ? null : (
          <div className="hidden desktop:block landscape-phone:block">
            <StatusDot label={t.landing.offlineCached} variant="offline" />
          </div>
        )}
      </div>
    </div>
  );
}
