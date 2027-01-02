import {
  Cable,
  ChevronDown,
  ChevronUp,
  GripHorizontal,
  Layers,
  Plane,
  Rocket,
  Satellite,
  X,
} from "lucide-react";
import type { ReactElement } from "react";

import type { SubmarineCablesController } from "@/lib/cables/useSubmarineCables";
import type { DataMode } from "@/lib/data-mode";
import type { LiveFlightsController } from "@/lib/flights/useLiveFlights";
import { getTranslations } from "@/lib/i18n/translations";
import type { TranslationDictionary } from "@/lib/i18n/translations";
import type { LiveLaunchesController } from "@/lib/rockets/useLiveLaunches";
import type { LiveSatellitesController } from "@/lib/satellites/useLiveSatellites";
import type {
  AppLanguage,
  DemoSimulationSettings,
  PanelId,
  PanelOffset,
} from "@/lib/settings/config-store";
import { DraggablePanel } from "./DraggablePanel";

type StatusPresentation = {
  label: string;
  dotClass: string;
  textClass: string;
};

function statusMeta(
  dataMode: DataMode,
  flights: LiveFlightsController,
  satellites: LiveSatellitesController,
  launches: LiveLaunchesController,
  t: TranslationDictionary,
): StatusPresentation {
  const anyEnabled = flights.enabled || satellites.enabled || launches.enabled;
  if (!anyEnabled) {
    return {
      label: dataMode === "demo" ? `DEMO · ${t.layers.statusStandby}` : t.layers.statusStandby,
      dotClass: "bg-muted-foreground/45",
      textClass: "text-muted-foreground",
    };
  }
  if (dataMode === "demo") {
    return {
      label: t.layers.statusDemoSimulated,
      dotClass: "bg-amber-300",
      textClass: "text-amber-200/95",
    };
  }
  const activeStatuses = new Set([
    flights.enabled ? flights.status : null,
    satellites.enabled ? satellites.status : null,
    launches.enabled ? launches.status : null,
  ]);
  if (activeStatuses.has("live")) {
    if (flights.enabled && flights.status === "live") {
      const provider = flights.provider === "adsb-lol" ? "ADSB" : "OPENSKY";
      const scope = flights.coverage === "regional" ? "REGIONAL" : "GLOBAL";
      return {
        label: `LIVE · ${provider} ${scope}`,
        dotClass: "bg-online",
        textClass: "text-online",
      };
    }
    return {
      label: t.layers.statusLiveTelemetry,
      dotClass: "bg-online",
      textClass: "text-online",
    };
  }
  if (activeStatuses.has("stale")) {
    return {
      label: t.layers.statusCachedStale,
      dotClass: "bg-amber-400",
      textClass: "text-amber-300/90",
    };
  }
  if (activeStatuses.has("loading")) {
    return {
      label: t.layers.statusConnecting,
      dotClass: "bg-electric animate-pulse motion-reduce:animate-none",
      textClass: "text-hud",
    };
  }
  if (activeStatuses.has("offline")) {
    return {
      label: t.layers.statusOffline,
      dotClass: "border border-muted-foreground/60 bg-transparent",
      textClass: "text-muted-foreground",
    };
  }
  if (activeStatuses.has("error")) {
    return {
      label: t.layers.statusUnavailable,
      dotClass: "bg-amber-400",
      textClass: "text-amber-300/90",
    };
  }
  return {
    label: t.layers.statusStandby,
    dotClass: "bg-muted-foreground/45",
    textClass: "text-muted-foreground",
  };
}

export function LayersDrawer({
  open,
  onToggleOpen,
  dataMode,
  onChangeDataMode,
  demoSettings,
  language = "en",
  panelOffset = null,
  panelZIndex,
  onFocusPanel,
  onPanelOffsetChange,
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
  direction = "up",
}: {
  open: boolean;
  onToggleOpen: () => void;
  dataMode: DataMode;
  onChangeDataMode: (mode: DataMode) => void;
  demoSettings: DemoSimulationSettings;
  language?: AppLanguage;
  panelOffset?: PanelOffset | null;
  panelZIndex?: number | undefined;
  onFocusPanel?: ((panelId: PanelId) => void) | undefined;
  onPanelOffsetChange?: (panelId: PanelId, offset: PanelOffset) => void;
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
  direction?: "up" | "down";
}): ReactElement {
  const t = getTranslations(language);
  const meta = statusMeta(dataMode, flights, satellites, launches, t);
  const activeCount =
    (flights.enabled ? 1 : 0) +
    (satellites.enabled ? 1 : 0) +
    (launches.enabled ? 1 : 0) +
    (cables.enabled ? 1 : 0);
  const anyEnabled = activeCount > 0;
  const allEnabled = activeCount === 4;

  return (
    <div className="pointer-events-auto relative">
      <button
        type="button"
        data-testid="layers-toggle-pill"
        aria-expanded={open}
        aria-controls="gx-layers-drawer"
        onClick={onToggleOpen}
        className={`hud-label hud-pill touch-manipulation flex h-8 items-center gap-1.5 rounded-full px-3 text-[0.6rem] text-foreground/90 transition-all duration-200 hover:border-hud/60 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud desktop:h-10 desktop:gap-2 desktop:px-4 desktop:text-[0.65rem] landscape-phone:h-8 landscape-phone:px-3 ${
          anyEnabled ? "border-hud/45" : ""
        }`}
      >
        <Layers className="size-3.5 text-hud" />
        <span>{t.nav.layers}</span>
        {activeCount > 0 ? (
          <span translate="no" className="notranslate font-mono text-[0.6rem] text-hud">
            {`· ${String(activeCount)}`}
          </span>
        ) : null}
        {open ? (
          <ChevronDown className="size-3 text-muted-foreground" />
        ) : (
          <ChevronUp className="size-3 text-muted-foreground" />
        )}
      </button>

      {open ? (
        <DraggablePanel
          panelId="layers"
          offset={panelOffset}
          zIndex={panelZIndex}
          onFocus={onFocusPanel}
          onOffsetChange={(id, next) => {
            onPanelOffsetChange?.(id, next);
          }}
          className={`absolute z-30 ${
            direction === "up"
              ? "bottom-11 left-0 desktop:bottom-12 landscape-phone:bottom-10"
              : "left-1/2 top-10 -translate-x-1/2"
          }`}
        >
          <section
            id="gx-layers-drawer"
            aria-label={t.layers.title}
            className="hud-panel w-[min(calc(100vw-2rem),17.5rem)] rounded-2xl p-3 desktop:w-72 desktop:p-3.5 landscape-phone:w-56 landscape-phone:p-2.5"
          >
            <div
              data-drag-handle="true"
              title={t.nav.dragPanel}
              className="flex cursor-grab items-center justify-between gap-2 active:cursor-grabbing"
            >
              <div className="flex items-center gap-1.5">
                <GripHorizontal className="size-3.5 text-hud/60" />
                <p className="hud-label text-hud">{t.layers.title}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <div
                  role="group"
                  aria-label="Data mode"
                  className="inline-flex rounded-full border border-hud/25 bg-space/60 p-0.5 font-mono text-[0.55rem]"
                >
                  <button
                    type="button"
                    data-testid="mode-real-btn"
                    aria-pressed={dataMode === "real"}
                    onClick={() => {
                      onChangeDataMode("real");
                    }}
                    className={`rounded-full px-2 py-0.5 transition-colors ${
                      dataMode === "real" ? "bg-hud/25 text-hud" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {t.layers.realMode}
                  </button>
                  <button
                    type="button"
                    data-testid="mode-demo-btn"
                    aria-pressed={dataMode === "demo"}
                    onClick={() => {
                      onChangeDataMode("demo");
                    }}
                    className={`rounded-full px-2 py-0.5 transition-colors ${
                      dataMode === "demo"
                        ? "bg-amber-400/20 text-amber-200"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {t.layers.demoMode}
                  </button>
                </div>
                <button
                  type="button"
                  data-testid="layers-close-btn"
                  aria-label={t.nav.close}
                  onClick={onToggleOpen}
                  className="flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-hud/10 hover:text-hud"
                >
                  <X className="size-3" />
                </button>
              </div>
            </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-1.5 font-mono text-[0.55rem] ${meta.textClass}`}>
              <span className={`size-1.5 rounded-full ${meta.dotClass}`} />
              <span>{meta.label}</span>
            </span>
          </div>

          <div
            role="group"
            aria-label={t.layers.title}
            className="mt-2 grid grid-cols-2 gap-1.5"
          >
            <button
              type="button"
              data-testid="layers-enable-all"
              disabled={allEnabled}
              onClick={onEnableAllLayers}
              className="touch-manipulation rounded-lg border border-hud/25 bg-space/55 px-2 py-1 font-mono text-[0.5rem] uppercase tracking-wider text-foreground/85 transition-colors hover:border-hud/60 hover:bg-hud/15 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t.layers.enableAll}
            </button>
            <button
              type="button"
              data-testid="layers-disable-all"
              disabled={!anyEnabled}
              onClick={onDisableAllLayers}
              className="touch-manipulation rounded-lg border border-hud/25 bg-space/55 px-2 py-1 font-mono text-[0.5rem] uppercase tracking-wider text-foreground/85 transition-colors hover:border-hud/60 hover:bg-hud/15 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t.layers.disableAll}
            </button>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={flights.enabled}
            data-testid="toggle-live-aircraft"
            onClick={onToggleFlights}
            className={`touch-manipulation mt-2.5 flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-hud ${
              flights.enabled
                ? "border-hud/50 bg-hud/12 text-foreground"
                : "border-hud/15 bg-space/40 text-foreground/80 hover:border-hud/35"
            }`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Plane className={`size-4 shrink-0 ${flights.enabled ? "text-hud" : "text-muted-foreground"}`} />
              <span className="min-w-0">
                <span className="block font-display text-xs tracking-[0.12em]">
                  {t.layers.aircraft.toUpperCase()}
                </span>
                <span className="block truncate text-[0.65rem] text-muted-foreground">
                  {flights.enabled
                    ? flights.count > 0
                      ? dataMode === "demo"
                        ? `${flights.count.toLocaleString("en-US")} simulated flights`
                        : `${flights.count.toLocaleString("en-US")} active vectors`
                      : flights.status === "loading"
                        ? "Fetching live traffic…"
                        : "Awaiting live snapshot"
                    : dataMode === "demo"
                      ? `${demoSettings.aircraftCount.toLocaleString("en-US")} simulated global flights`
                      : "Real-time ADS-B traffic"}
                </span>
              </span>
            </span>
            <span
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                flights.enabled ? "border-hud bg-hud/25" : "border-hud/20 bg-space/70"
              }`}
            >
              <span
                className={`inline-block size-3.5 rounded-full transition-transform ${
                  flights.enabled ? "translate-x-4 bg-hud shadow-glow" : "translate-x-0.5 bg-muted-foreground/60"
                }`}
              />
            </span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={satellites.enabled}
            data-testid="toggle-live-satellites"
            onClick={onToggleSatellites}
            className={`touch-manipulation mt-2 flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-hud ${
              satellites.enabled
                ? "border-hud/50 bg-hud/12 text-foreground"
                : "border-hud/15 bg-space/40 text-foreground/80 hover:border-hud/35"
            }`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Satellite className={`size-4 shrink-0 ${satellites.enabled ? "text-hud" : "text-muted-foreground"}`} />
              <span className="min-w-0">
                <span className="block font-display text-xs tracking-[0.12em]">
                  {t.layers.satellites.toUpperCase()}
                </span>
                <span className="block truncate text-[0.65rem] text-muted-foreground">
                  {satellites.enabled
                    ? satellites.count > 0
                      ? dataMode === "demo"
                        ? `${satellites.count.toLocaleString("en-US")} simulated orbits`
                        : `${satellites.count.toLocaleString("en-US")} active ephemerides`
                      : satellites.status === "loading"
                        ? "Fetching CelesTrak OMM…"
                        : satellites.status === "offline"
                          ? "Offline · no cached ephemeris"
                          : "Awaiting orbital catalog"
                    : dataMode === "demo"
                      ? `${demoSettings.satelliteCount.toLocaleString("en-US")} simulated LEO/MEO/GEO orbits`
                      : "CelesTrak orbital tracking"}
                </span>
              </span>
            </span>
            <span
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                satellites.enabled ? "border-hud bg-hud/25" : "border-hud/20 bg-space/70"
              }`}
            >
              <span
                className={`inline-block size-3.5 rounded-full transition-transform ${
                  satellites.enabled ? "translate-x-4 bg-hud shadow-glow" : "translate-x-0.5 bg-muted-foreground/60"
                }`}
              />
            </span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={launches.enabled}
            data-testid="toggle-live-rockets"
            onClick={onToggleLaunches}
            className={`touch-manipulation mt-2 flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-hud ${
              launches.enabled
                ? "border-hud/50 bg-hud/12 text-foreground"
                : "border-hud/15 bg-space/40 text-foreground/80 hover:border-hud/35"
            }`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Rocket className={`size-4 shrink-0 ${launches.enabled ? "text-hud" : "text-muted-foreground"}`} />
              <span className="min-w-0">
                <span className="block font-display text-xs tracking-[0.12em]">
                  {t.layers.rockets.toUpperCase()}
                </span>
                <span className="block truncate text-[0.65rem] text-muted-foreground">
                  {launches.enabled
                    ? launches.count > 0
                      ? dataMode === "demo"
                        ? `${launches.count.toLocaleString("en-US")} simulated launches`
                        : (() => {
                            let activeN = 0;
                            let upcomingN = 0;
                            for (const item of launches.launches) {
                              if (item.eventKind === "active") {
                                activeN += 1;
                              } else if (item.eventKind === "upcoming") {
                                upcomingN += 1;
                              }
                            }
                            return `${String(activeN)} active · ${String(upcomingN)} upcoming`;
                          })()
                      : launches.status === "loading"
                        ? "Fetching launch feeds…"
                        : launches.status === "error"
                          ? "Feed unavailable"
                          : "Awaiting launch schedule"
                    : dataMode === "demo"
                      ? `${String(demoSettings.rocketCount)} simulated ascent trajectories`
                      : "Global launch trajectories"}
                </span>
              </span>
            </span>
            <span
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                launches.enabled ? "border-hud bg-hud/25" : "border-hud/20 bg-space/70"
              }`}
            >
              <span
                className={`inline-block size-3.5 rounded-full transition-transform ${
                  launches.enabled ? "translate-x-4 bg-hud shadow-glow" : "translate-x-0.5 bg-muted-foreground/60"
                }`}
              />
            </span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={cables.enabled}
            data-testid="toggle-submarine-cables"
            onClick={onToggleCables}
            className={`touch-manipulation mt-2 flex w-full items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all duration-200 focus-visible:outline-2 focus-visible:outline-hud ${
              cables.enabled
                ? "border-hud/50 bg-hud/12 text-foreground"
                : "border-hud/15 bg-space/40 text-foreground/80 hover:border-hud/35"
            }`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Cable className={`size-4 shrink-0 ${cables.enabled ? "text-hud" : "text-muted-foreground"}`} />
              <span className="min-w-0">
                <span className="block font-display text-xs tracking-[0.12em]">
                  {t.layers.cables.toUpperCase()}
                </span>
                <span className="block truncate text-[0.65rem] text-muted-foreground">
                  {cables.enabled
                    ? `${cables.count.toLocaleString("en-US")} global fiber routes`
                    : dataMode === "demo"
                      ? `${String(demoSettings.cableCount)} simulated ocean routes`
                      : "36 real documented cable routes"}
                </span>
              </span>
            </span>
            <span
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                cables.enabled ? "border-hud bg-hud/25" : "border-hud/20 bg-space/70"
              }`}
            >
              <span
                className={`inline-block size-3.5 rounded-full transition-transform ${
                  cables.enabled ? "translate-x-4 bg-hud shadow-glow" : "translate-x-0.5 bg-muted-foreground/60"
                }`}
              />
            </span>
          </button>

          {flights.enabled &&
          dataMode === "real" &&
          flights.staleReason !== null &&
          flights.provider === "adsb-lol" ? (
            <p className="mt-2 text-[0.62rem] leading-4 text-muted-foreground">
              {flights.coverage === "regional"
                ? "OpenSky busy · showing live ADS-B regional fallback."
                : flights.staleReason.includes(":military")
                  ? "OpenSky busy · showing live ADS-B military fallback."
                  : "OpenSky busy · showing live ADS-B multi-region fallback."}
            </p>
          ) : null}

          <div className="mt-3 border-t border-hud/12 pt-2.5">
            <p className="text-[0.58rem] leading-4 text-muted-foreground/85">
              {dataMode === "demo" ? t.layers.demoNotice : t.layers.realNotice}
            </p>
            <p className="mt-1 font-mono text-[0.52rem] text-hud/70">{t.layers.footerHint}</p>
          </div>
          </section>
        </DraggablePanel>
      ) : null}
    </div>
  );
}
