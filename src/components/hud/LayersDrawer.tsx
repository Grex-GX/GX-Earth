import { Cable, ChevronDown, ChevronUp, Layers, Plane, Rocket, Satellite } from "lucide-react";
import type { ReactElement } from "react";

import type { SubmarineCablesController } from "@/lib/cables/useSubmarineCables";
import type { DataMode } from "@/lib/data-mode";
import type { LiveFlightsController } from "@/lib/flights/useLiveFlights";
import type { LiveLaunchesController } from "@/lib/rockets/useLiveLaunches";
import type { LiveSatellitesController } from "@/lib/satellites/useLiveSatellites";
import type { DemoSimulationSettings } from "@/lib/settings/config-store";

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
): StatusPresentation {
  const anyEnabled = flights.enabled || satellites.enabled || launches.enabled;
  if (!anyEnabled) {
    return {
      label: dataMode === "demo" ? "DEMO · STANDBY" : "STANDBY",
      dotClass: "bg-muted-foreground/45",
      textClass: "text-muted-foreground",
    };
  }
  if (dataMode === "demo") {
    return {
      label: "DEMO · SIMULATED",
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
      const provider = flights.provider === "adsb-lol" ? "ADSB.LOL" : "OPENSKY";
      const scope = flights.coverage === "regional" ? "REGIONAL" : "GLOBAL";
      return {
        label: `LIVE · ${provider} ${scope}`,
        dotClass: "bg-online",
        textClass: "text-online",
      };
    }
    return {
      label: "LIVE TELEMETRY",
      dotClass: "bg-online",
      textClass: "text-online",
    };
  }
  if (activeStatuses.has("stale")) {
    return {
      label: "CACHED · STALE",
      dotClass: "bg-amber-400",
      textClass: "text-amber-300/90",
    };
  }
  if (activeStatuses.has("loading")) {
    return {
      label: "CONNECTING",
      dotClass: "bg-electric animate-pulse motion-reduce:animate-none",
      textClass: "text-hud",
    };
  }
  if (activeStatuses.has("offline")) {
    return {
      label: "OFFLINE",
      dotClass: "border border-muted-foreground/60 bg-transparent",
      textClass: "text-muted-foreground",
    };
  }
  if (activeStatuses.has("error")) {
    return {
      label: "FEED UNAVAILABLE",
      dotClass: "bg-amber-400",
      textClass: "text-amber-300/90",
    };
  }
  return {
    label: "STANDBY",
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
  flights,
  onToggleFlights,
  satellites,
  onToggleSatellites,
  launches,
  onToggleLaunches,
  cables,
  onToggleCables,
  direction = "up",
}: {
  open: boolean;
  onToggleOpen: () => void;
  dataMode: DataMode;
  onChangeDataMode: (mode: DataMode) => void;
  demoSettings: DemoSimulationSettings;
  flights: LiveFlightsController;
  onToggleFlights: () => void;
  satellites: LiveSatellitesController;
  onToggleSatellites: () => void;
  launches: LiveLaunchesController;
  onToggleLaunches: () => void;
  cables: SubmarineCablesController;
  onToggleCables: () => void;
  direction?: "up" | "down";
}): ReactElement {
  const meta = statusMeta(dataMode, flights, satellites, launches);
  const activeCount =
    (flights.enabled ? 1 : 0) +
    (satellites.enabled ? 1 : 0) +
    (launches.enabled ? 1 : 0) +
    (cables.enabled ? 1 : 0);
  const anyEnabled = activeCount > 0;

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
        <span>Layers</span>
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
        <section
          id="gx-layers-drawer"
          aria-label="Planetary data layers"
          className={`hud-panel absolute z-30 w-[min(calc(100vw-2rem),17.5rem)] rounded-2xl p-3 desktop:w-72 desktop:p-3.5 landscape-phone:w-56 landscape-phone:p-2.5 ${
            direction === "up"
              ? "bottom-11 left-0 desktop:bottom-12 landscape-phone:bottom-10"
              : "left-1/2 top-10 -translate-x-1/2"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="hud-label text-hud">
              {dataMode === "demo" ? "Demo simulation" : "Live telemetry"}
            </p>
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
                REAL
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
                DEMO
              </button>
            </div>
          </div>

          <div className="mt-2 flex items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-1.5 font-mono text-[0.55rem] ${meta.textClass}`}>
              <span className={`size-1.5 rounded-full ${meta.dotClass}`} />
              <span>{meta.label}</span>
            </span>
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
                <span className="block font-display text-xs tracking-[0.12em]">AIRCRAFT</span>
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
                <span className="block font-display text-xs tracking-[0.12em]">SATELLITES</span>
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
                <span className="block font-display text-xs tracking-[0.12em]">ROCKETS</span>
                <span className="block truncate text-[0.65rem] text-muted-foreground">
                  {launches.enabled
                    ? launches.count > 0
                      ? dataMode === "demo"
                        ? `${launches.count.toLocaleString("en-US")} simulated launches`
                        : `${launches.count.toLocaleString("en-US")} recent launches`
                      : launches.status === "loading"
                        ? "Fetching Launch Library 2…"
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
                <span className="block font-display text-xs tracking-[0.12em]">SUBMARINE CABLES</span>
                <span className="block truncate text-[0.65rem] text-muted-foreground">
                  {cables.enabled
                    ? `${cables.count.toLocaleString("en-US")} global fiber routes`
                    : "Transoceanic fiber backbone"}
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
            <div className="flex items-center justify-between gap-2">
              <p className="hud-label text-[0.55rem]">Holographic ambience</p>
              <span className="font-mono text-[0.55rem] text-hud/70">◇ SYNTHETIC</span>
            </div>
            <p className="mt-1 text-[0.62rem] leading-4 text-muted-foreground/85">
              Orbital sensor modules and city arcs are visual hologram layers, distinct from live ADS-B data.
            </p>
          </div>
        </section>
      ) : null}
    </div>
  );
}
