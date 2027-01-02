import { GripHorizontal, RotateCcw, Terminal, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import type { SubmarineCablesController } from "@/lib/cables/useSubmarineCables";
import {
  createSceneDiagnostics,
  formatMetricFps,
  formatMetricLatencyMs,
  readMemoryUsageMb,
} from "@/lib/diagnostics/scene-diagnostics";
import type {
  MemoryUsageSnapshot,
  SceneDiagnostics,
  SceneDiagnosticsRef,
} from "@/lib/diagnostics/scene-diagnostics";
import type { LiveFlightsController } from "@/lib/flights/useLiveFlights";
import { getTranslations } from "@/lib/i18n/translations";
import type { LiveLaunchesController } from "@/lib/rockets/useLiveLaunches";
import type { LiveSatellitesController } from "@/lib/satellites/useLiveSatellites";
import {
  DEFAULT_DEMO_AIRCRAFT,
  DEFAULT_DEMO_CABLES,
  DEFAULT_DEMO_ROCKETS,
  DEFAULT_DEMO_SATELLITES,
  MAX_DEMO_AIRCRAFT_SETTING,
  MAX_DEMO_CABLES_SETTING,
  MAX_DEMO_ROCKETS_SETTING,
  MAX_DEMO_SATELLITES_SETTING,
} from "@/lib/settings/config-store";
import type { AppSettingsController, PanelId } from "@/lib/settings/config-store";
import { DraggablePanel } from "./DraggablePanel";

function formatTimestamp(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) {
    return "—";
  }
  const d = new Date(ms);
  return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}:${String(d.getUTCSeconds()).padStart(2, "0")}Z`;
}

function Metric({
  label,
  value,
  testId,
}: {
  label: string;
  value: string;
  testId?: string;
}): ReactElement {
  return (
    <div className="rounded-lg border border-hud/10 bg-space/45 px-2 py-1">
      <p className="font-mono text-[0.46rem] uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p
        data-testid={testId}
        translate="no"
        className="notranslate truncate font-mono text-[0.64rem] text-foreground"
      >
        {value}
      </p>
    </div>
  );
}

function ProviderRow({
  name,
  provider,
  status,
  latencyMs,
  cache,
  updatedMs,
  error,
}: {
  name: string;
  provider: string;
  status: string;
  latencyMs: number | null;
  cache: string;
  updatedMs: number | null;
  error: string | null;
}): ReactElement {
  return (
    <div className="rounded-lg border border-hud/10 bg-space/40 px-2 py-1.5 font-mono text-[0.52rem]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-foreground/90">{name}</span>
        <span className="uppercase text-hud">{`${provider} · ${status}`}</span>
      </div>
      <div className="mt-0.5 flex items-center justify-between gap-2 text-muted-foreground">
        <span>{latencyMs === null ? "—" : `${String(latencyMs)} ms`}</span>
        <span>{cache}</span>
        <span>{formatTimestamp(updatedMs)}</span>
      </div>
      {error !== null && error.length > 0 ? (
        <p className="mt-0.5 truncate text-amber-300/90">{error}</p>
      ) : null}
    </div>
  );
}

export function DeveloperTelemetryStrip({
  diagnosticsRef,
  controller,
  networkLatencyMs,
}: {
  diagnosticsRef: SceneDiagnosticsRef;
  controller: AppSettingsController;
  networkLatencyMs: number | null;
}): ReactElement {
  const [diag, setDiag] = useState<SceneDiagnostics>(createSceneDiagnostics);

  useEffect(() => {
    const sync = (): void => {
      setDiag({ ...diagnosticsRef.current });
    };
    sync();
    const id = window.setInterval(sync, 500);
    return () => {
      window.clearInterval(id);
    };
  }, [diagnosticsRef]);

  return (
    <div
      data-testid="developer-telemetry-strip"
      className="hud-pill pointer-events-none fixed left-1/2 top-4 z-30 hidden -translate-x-1/2 items-center gap-3 rounded-full px-3.5 py-1 font-mono text-[0.56rem] text-foreground/90 desktop:flex"
    >
      <span className="text-amber-300">DEV</span>
      <span>{`RND ${formatMetricFps(diag.renderingFps)}`}</span>
      <span>{`HAND ${formatMetricFps(diag.handTrackingFps)}`}</span>
      <span>{`NET ${formatMetricLatencyMs(networkLatencyMs)}`}</span>
      <span>{`${String(diag.drawCalls)} DC`}</span>
      <span>{`${diag.triangles.toLocaleString("en-US")} TRI`}</span>
      {controller.settings.developer.showCameraMetrics ? (
        <span className="text-hud">
          {`${diag.cameraLat.toFixed(1)}°, ${diag.cameraLng.toFixed(1)}° · r${diag.cameraDistance.toFixed(2)}`}
        </span>
      ) : null}
    </div>
  );
}

export function DeveloperPanel({
  open,
  onClose,
  controller,
  diagnosticsRef,
  networkLatencyMs,
  panelZIndex,
  onFocusPanel,
  flights,
  satellites,
  launches,
  cables,
}: {
  open: boolean;
  onClose: () => void;
  controller: AppSettingsController;
  diagnosticsRef: SceneDiagnosticsRef;
  networkLatencyMs: number | null;
  panelZIndex?: number | undefined;
  onFocusPanel?: ((panelId: PanelId) => void) | undefined;
  flights: LiveFlightsController;
  satellites: LiveSatellitesController;
  launches: LiveLaunchesController;
  cables: SubmarineCablesController;
}): ReactElement | null {
  const [diag, setDiag] = useState<SceneDiagnostics>(createSceneDiagnostics);
  const [memory, setMemory] = useState<MemoryUsageSnapshot | null>(null);
  const t = getTranslations(controller.settings.language);
  const { settings, setDemoSetting, setDeveloperSetting, setPanelOffset, resetDeveloper } = controller;

  useEffect(() => {
    if (!open) {
      return () => {};
    }
    const sync = (): void => {
      const cur = diagnosticsRef.current;
      setDiag({
        ...cur,
        aircraftRegions: { ...cur.aircraftRegions },
        satelliteRegimes: { ...cur.satelliteRegimes },
      });
      setMemory(readMemoryUsageMb());
    };
    sync();
    const id = window.setInterval(sync, 500);
    return () => {
      window.clearInterval(id);
    };
  }, [open, diagnosticsRef]);

  if (!open || !settings.developer.enabled) {
    return null;
  }

  const activeLayerNames: Array<string> = [];
  if (settings.layers.aircraft) {
    activeLayerNames.push("AIR");
  }
  if (settings.layers.satellites) {
    activeLayerNames.push("SAT");
  }
  if (settings.layers.rockets) {
    activeLayerNames.push("RKT");
  }
  if (settings.layers.cables) {
    activeLayerNames.push("CBL");
  }
  if (settings.layers.cityLights) {
    activeLayerNames.push("CTY");
  }
  if (settings.layers.borders) {
    activeLayerNames.push("BRD");
  }
  if (settings.layers.trajectories) {
    activeLayerNames.push("TRJ");
  }

  const applyPreset = (aircraft: number, sats: number, rockets: number, cableCount: number): void => {
    setDemoSetting("aircraftCount", aircraft);
    setDemoSetting("satelliteCount", sats);
    setDemoSetting("rocketCount", rockets);
    setDemoSetting("cableCount", cableCount);
  };

  return (
    <DraggablePanel
      panelId="developer"
      offset={settings.panelLayout.developer}
      zIndex={panelZIndex}
      onFocus={onFocusPanel}
      onOffsetChange={setPanelOffset}
      className="pointer-events-auto fixed left-10 top-24 z-30 hidden desktop:block"
    >
      <section
        data-testid="developer-panel"
        aria-label={t.developer.title}
        className="hud-panel max-h-[min(78vh,38rem)] w-[22.5rem] overflow-y-auto rounded-2xl p-3.5"
      >
        <div
          data-drag-handle="true"
          title={t.nav.dragPanel}
          className="flex cursor-grab items-center justify-between gap-2 active:cursor-grabbing"
        >
          <div className="flex items-center gap-1.5">
            <GripHorizontal className="size-3.5 text-amber-300/70" />
            <Terminal className="size-3.5 text-amber-300" />
            <p className="hud-label text-amber-200">{t.developer.title}</p>
            <span className="rounded border border-amber-300/35 bg-amber-400/10 px-1 py-0.5 font-mono text-[0.44rem] text-amber-200">
              {t.developer.experimentalBadge}
            </span>
          </div>
          <button
            type="button"
            aria-label={t.nav.close}
            onClick={onClose}
            className="flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-hud/10 hover:text-hud"
          >
            <X className="size-3.5" />
          </button>
        </div>

        <div className="mt-2.5 space-y-1.5">
          <p className="hud-label text-[0.5rem]">{t.developer.perfSection}</p>
          <div className="grid grid-cols-3 gap-1.5">
            <Metric
              testId="dev-rendering-fps"
              label={t.developer.renderingFps}
              value={formatMetricFps(diag.renderingFps)}
            />
            <Metric
              testId="dev-hand-tracking-fps"
              label={t.developer.handTrackingFps}
              value={formatMetricFps(diag.handTrackingFps)}
            />
            <Metric
              testId="dev-network-latency"
              label={t.developer.networkLatency}
              value={formatMetricLatencyMs(networkLatencyMs)}
            />
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <Metric
              label={t.developer.frameTime}
              value={diag.frameTimeMs === null ? "N/A" : `${diag.frameTimeMs.toFixed(1)} ms`}
            />
            <Metric label={t.developer.dpr} value={diag.dpr.toFixed(2)} />
            <Metric
              label={t.developer.memory}
              value={memory === null ? "N/A" : `${String(Math.round(memory.usedMb))} MB`}
            />
          </div>
        </div>

        <div className="mt-2.5 space-y-1.5 border-t border-hud/12 pt-2">
          <p className="hud-label text-[0.5rem]">{t.developer.entitiesSection}</p>
          <div className="grid grid-cols-2 gap-1.5">
            <Metric
              label={`${t.layers.aircraft} (${settings.dataMode.toUpperCase()})`}
              value={`${String(diag.instancedAircraft)} / ${String(flights.generatedCount)}`}
            />
            <Metric
              label={`${t.layers.satellites} (${settings.dataMode.toUpperCase()})`}
              value={`${String(diag.instancedSatellites)} / ${String(satellites.generatedCount)}`}
            />
            <Metric
              label={`${t.layers.rockets} (${settings.dataMode.toUpperCase()})`}
              value={`${String(diag.instancedRockets)} / ${String(launches.generatedCount)}`}
            />
            <Metric
              label={`${t.layers.cables} (${settings.dataMode.toUpperCase()})`}
              value={`${String(cables.count)} / ${String(cables.generatedCount)}`}
            />
          </div>
        </div>

        <div
          data-testid="dev-aircraft-diagnostics"
          className="mt-2.5 space-y-1.5 border-t border-hud/12 pt-2"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="hud-label text-[0.5rem]">{t.developer.aircraftDiagSection}</p>
            <span
              data-testid="dev-aircraft-scale"
              translate="no"
              className="notranslate font-mono text-[0.48rem] text-hud"
            >
              {`${t.developer.markerScale}: ${String(Math.round(diag.aircraftMarkerScale * 100))}%`}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <Metric
              label={t.developer.pipelineCounts}
              value={`${String(diag.aircraftReceived)}/${String(diag.aircraftUnique)}/${String(diag.instancedAircraft)}`}
            />
            <Metric
              label={t.developer.dupAndOverlaps}
              value={`${String(diag.aircraftDupCoords)}/${String(diag.aircraftMicroFiltered)}/${String(diag.aircraftOverlaps)}`}
            />
            <Metric
              label={t.developer.updateCpuAndRtt}
              value={`${diag.aircraftStepMs.toFixed(2)}ms/${flights.responseTimeMs === null ? "—" : `${String(flights.responseTimeMs)}ms`}`}
            />
          </div>
          <div className="rounded-lg border border-hud/10 bg-space/40 px-2 py-1 font-mono text-[0.48rem]">
            <p className="uppercase tracking-wider text-muted-foreground">
              {t.developer.regionalDistribution}
            </p>
            <p translate="no" className="notranslate mt-0.5 text-[0.54rem] text-foreground/90">
              {`NA:${String(diag.aircraftRegions.na)} EU:${String(diag.aircraftRegions.eu)} AS:${String(diag.aircraftRegions.asia)} ME:${String(diag.aircraftRegions.me)} SA:${String(diag.aircraftRegions.sa)} AF:${String(diag.aircraftRegions.af)} OC:${String(diag.aircraftRegions.oc)} OCN:${String(diag.aircraftRegions.ocean)}`}
            </p>
          </div>
        </div>

        <div
          data-testid="dev-satellite-diagnostics"
          className="mt-2.5 space-y-1.5 border-t border-hud/12 pt-2"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="hud-label text-[0.5rem]">{t.developer.satelliteDiagSection}</p>
            <span
              data-testid="dev-satellite-scale"
              translate="no"
              className="notranslate font-mono text-[0.48rem] text-hud"
            >
              {`${t.developer.markerScale}: ${String(Math.round(diag.satelliteMarkerScale * 100))}%`}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <Metric
              label={t.developer.pipelineCounts}
              value={`${String(diag.satellitesReceived)}/${String(diag.satellitesUniqueIds)}/${String(diag.instancedSatellites)}`}
            />
            <Metric
              label={t.developer.dupAndOverlaps}
              value={`${String(diag.satellitesDupPositions)}/${String(diag.satellitesFiltered)}/${String(diag.satellitesOverlapPairs)}`}
            />
            <Metric
              label={t.developer.updateCpuAndRtt}
              value={`${diag.satellitesPropagationMs.toFixed(2)}ms/${satellites.responseTimeMs === null ? "—" : `${String(satellites.responseTimeMs)}ms`}`}
            />
          </div>
          <div className="rounded-lg border border-hud/10 bg-space/40 px-2 py-1 font-mono text-[0.48rem]">
            <p className="uppercase tracking-wider text-muted-foreground">
              {t.developer.orbitalRegimes}
            </p>
            <p translate="no" className="notranslate mt-0.5 text-[0.54rem] text-foreground/90">
              {`LEO:${String(diag.satelliteRegimes.leo)} MEO:${String(diag.satelliteRegimes.meo)} GEO:${String(diag.satelliteRegimes.geo)} HEO:${String(diag.satelliteRegimes.heo)}`}
            </p>
          </div>
        </div>

        <div className="mt-2.5 space-y-1.5 border-t border-hud/12 pt-2">
          <p className="hud-label text-[0.5rem]">{t.developer.providersSection}</p>
          <ProviderRow
            name={t.layers.aircraft}
            provider={flights.provider ?? "none"}
            status={flights.status}
            latencyMs={flights.responseTimeMs}
            cache={flights.cacheStatus}
            updatedMs={flights.observedAtMs}
            error={flights.lastError}
          />
          <ProviderRow
            name={t.layers.satellites}
            provider={satellites.provider ?? "none"}
            status={satellites.status}
            latencyMs={satellites.responseTimeMs}
            cache={satellites.cacheStatus}
            updatedMs={satellites.observedAtMs}
            error={satellites.lastError}
          />
          <ProviderRow
            name={t.layers.rockets}
            provider={launches.provider ?? "none"}
            status={launches.status}
            latencyMs={launches.responseTimeMs}
            cache={launches.cacheStatus}
            updatedMs={launches.observedAtMs}
            error={launches.lastError}
          />
          <ProviderRow
            name={t.layers.cables}
            provider={cables.providerLabel}
            status={cables.enabled ? (settings.dataMode === "demo" ? "demo" : "local") : "off"}
            latencyMs={null}
            cache={cables.cacheStatus}
            updatedMs={null}
            error={null}
          />
        </div>

        <div className="mt-2.5 space-y-1.5 border-t border-hud/12 pt-2">
          <p className="hud-label text-[0.5rem]">{t.developer.renderingSection}</p>
          <div className="grid grid-cols-3 gap-1.5">
            <Metric label={t.developer.drawCalls} value={String(diag.drawCalls)} />
            <Metric label={t.developer.triangles} value={diag.triangles.toLocaleString("en-US")} />
            <Metric label={t.developer.cameraDist} value={diag.cameraDistance.toFixed(2)} />
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Metric
              label={t.developer.cameraCoord}
              value={`${diag.cameraLat.toFixed(1)}°, ${diag.cameraLng.toFixed(1)}°`}
            />
            <Metric
              label={t.developer.activeLayers}
              value={activeLayerNames.length > 0 ? activeLayerNames.join(" ") : "NONE"}
            />
          </div>
        </div>

        <div className="mt-2.5 space-y-1.5 border-t border-hud/12 pt-2">
          <div className="flex items-center justify-between gap-2">
            <p className="hud-label text-[0.5rem]">{t.developer.experimentalSection}</p>
            <button
              type="button"
              data-testid="dev-reset-experimental"
              onClick={resetDeveloper}
              className="inline-flex items-center gap-1 font-mono text-[0.5rem] text-muted-foreground hover:text-hud"
            >
              <RotateCcw className="size-2.5" />
              {t.developer.resetExperimental}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => {
                applyPreset(
                  DEFAULT_DEMO_AIRCRAFT,
                  DEFAULT_DEMO_SATELLITES,
                  DEFAULT_DEMO_ROCKETS,
                  DEFAULT_DEMO_CABLES,
                );
              }}
              className="rounded-full border border-hud/25 bg-space/50 py-1 font-mono text-[0.52rem] text-foreground/85 hover:border-hud hover:text-hud"
            >
              {t.developer.presetDefault}
            </button>
            <button
              type="button"
              onClick={() => {
                applyPreset(2000, 750, 60, 60);
              }}
              className="rounded-full border border-hud/25 bg-space/50 py-1 font-mono text-[0.52rem] text-foreground/85 hover:border-hud hover:text-hud"
            >
              {t.developer.presetHigh}
            </button>
            <button
              type="button"
              onClick={() => {
                applyPreset(
                  MAX_DEMO_AIRCRAFT_SETTING,
                  MAX_DEMO_SATELLITES_SETTING,
                  MAX_DEMO_ROCKETS_SETTING,
                  MAX_DEMO_CABLES_SETTING,
                );
              }}
              className="rounded-full border border-amber-300/35 bg-amber-400/10 py-1 font-mono text-[0.52rem] text-amber-200 hover:border-amber-300"
            >
              {t.developer.presetMax}
            </button>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              role="switch"
              aria-checked={settings.developer.showDiagnosticOverlay}
              onClick={() => {
                setDeveloperSetting(
                  "showDiagnosticOverlay",
                  !settings.developer.showDiagnosticOverlay,
                );
              }}
              className={`flex-1 rounded-full border py-1 font-mono text-[0.5rem] transition-colors ${
                settings.developer.showDiagnosticOverlay
                  ? "border-amber-300/60 bg-amber-400/15 text-amber-200"
                  : "border-hud/15 bg-space/50 text-muted-foreground"
              }`}
            >
              {t.developer.diagnosticOverlay}
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={settings.developer.showCameraMetrics}
              onClick={() => {
                setDeveloperSetting("showCameraMetrics", !settings.developer.showCameraMetrics);
              }}
              className={`flex-1 rounded-full border py-1 font-mono text-[0.5rem] transition-colors ${
                settings.developer.showCameraMetrics
                  ? "border-hud/55 bg-hud/15 text-hud"
                  : "border-hud/15 bg-space/50 text-muted-foreground"
              }`}
            >
              {t.developer.cameraMetrics}
            </button>
          </div>
        </div>
      </section>
    </DraggablePanel>
  );
}
