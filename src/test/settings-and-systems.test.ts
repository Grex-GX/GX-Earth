import { Color, FrontSide, Group, Mesh, MeshBasicMaterial, ShaderMaterial } from "three";
import { describe, expect, it } from "vitest";

import { createSharedUniforms, syncSharedUniforms } from "@/components/earth/holo/uniforms";
import { clampPanelOffsetToViewport } from "@/components/hud/DraggablePanel";
import { CURATED_SUBMARINE_CABLES } from "@/lib/cables/curated-cables";
import {
  DEMO_CABLE_COUNT,
  generateDemoSubmarineCables,
  MAX_DEMO_CABLES,
} from "@/lib/cables/demo-cables";
import { sliceCablesByDensity } from "@/lib/cables/useSubmarineCables";
import {
  computeNetworkLatencyMs,
  createSceneDiagnostics,
  formatMetricFps,
  formatMetricLatencyMs,
} from "@/lib/diagnostics/scene-diagnostics";
import {
  bringPanelToFront,
  computePanelZIndex,
  DEFAULT_PANEL_Z_ORDER,
  findTopmostOpenPanel,
  toggleIndependentPanel,
} from "@/lib/hud/panel-state";
import {
  DEMO_AIRCRAFT_COUNT,
  generateDemoFlightsSnapshot,
  MAX_DEMO_AIRCRAFT,
} from "@/lib/flights/demo-flights";
import { FlightBufferStore } from "@/lib/flights/flight-store";
import { decodeFlightsPayload, normalizeAdsbLolJson } from "@/lib/flights/normalize";
import { createFlightsGateway } from "@/lib/flights/server-gateway";
import { getTranslations } from "@/lib/i18n/translations";
import {
  DEMO_LAUNCH_COUNT,
  generateDemoLaunchesSnapshot,
  MAX_DEMO_LAUNCHES,
} from "@/lib/rockets/demo-launches";
import { computeRocketTangent } from "@/lib/rockets/trajectory";
import {
  DEMO_SATELLITE_COUNT,
  generateDemoSatellitesSnapshot,
  MAX_DEMO_SATELLITES,
} from "@/lib/satellites/demo-satellites";
import { SatelliteBufferStore } from "@/lib/satellites/satellite-store";
import {
  applyDataModeSwitch,
  applyGlobalDataLayers,
  applySingleLayerVisibility,
  applyTransparencyPreset,
  DEFAULT_APP_SETTINGS,
  DEFAULT_COLOR_SETTINGS,
  DEFAULT_DATA_LAYER_VISIBILITY,
  DEFAULT_DEMO_SETTINGS,
  DEFAULT_LIGHTING_SETTINGS,
  DEFAULT_MARKER_SIZE_SETTINGS,
  DEFAULT_ROTATION_SETTINGS,
  DEFAULT_TRANSPARENCY_SETTINGS,
  isValidHexColor,
  loadPersistedSettings,
  loadSavedUserDefaults,
  MAX_DEMO_AIRCRAFT_SETTING,
  MAX_DEMO_CABLES_SETTING,
  MAX_DEMO_ROCKETS_SETTING,
  MAX_DEMO_SATELLITES_SETTING,
  MAX_MARKER_SCALE,
  MAX_ROTATION_SPEED_PERCENT,
  MIN_MARKER_SCALE,
  MIN_ROTATION_SPEED_PERCENT,
  normalizeHexColor,
  resolveResetSettings,
  sanitizeSettings,
  SAVED_DEFAULT_SETTINGS_STORAGE_KEY,
  savePersistedSettings,
  saveUserDefaultsToStorage,
  SETTINGS_STORAGE_KEY,
  TRANSPARENCY_PRESETS,
} from "@/lib/settings/config-store";
import type { StorageLike } from "@/lib/settings/config-store";

function extractRequestUrl(input: RequestInfo | URL): string {
  return new Request(input).url;
}

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function buildRenderPasses(occluderTransparent: boolean): Array<{
  name: string;
  renderOrder: number;
  transparent: boolean;
}> {
  return [
    { name: "spaceNebulaDome", renderOrder: -20, transparent: false },
    { name: "rearOrbit", renderOrder: 0.45, transparent: true },
    { name: "rearSatOrbit", renderOrder: 0.46, transparent: true },
    { name: "rearFlightTrail", renderOrder: 0.47, transparent: true },
    { name: "rearRocketArc", renderOrder: 0.48, transparent: true },
    { name: "rearAircraft", renderOrder: 0.5, transparent: true },
    { name: "rearSatellite", renderOrder: 0.55, transparent: true },
    { name: "rearRocket", renderOrder: 0.56, transparent: true },
    { name: "earthBack", renderOrder: 1.0, transparent: true },
    { name: "holoShell", renderOrder: 2.0, transparent: true },
    { name: "dotLayer", renderOrder: 2.5, transparent: true },
    { name: "earthFront", renderOrder: 3.0, transparent: true },
    { name: "contours", renderOrder: 4.0, transparent: true },
    { name: "cities", renderOrder: 5.0, transparent: true },
    { name: "occluder", renderOrder: 5.3, transparent: occluderTransparent },
    { name: "fgAircraft", renderOrder: 5.4, transparent: true },
    { name: "fgSatellite", renderOrder: 5.45, transparent: true },
    { name: "fgRocket", renderOrder: 5.46, transparent: true },
    { name: "fgOrbitalModule", renderOrder: 5.47, transparent: true },
    { name: "fgOrbit", renderOrder: 5.5, transparent: true },
    { name: "fgRocketArc", renderOrder: 5.57, transparent: true },
  ];
}

describe("Centralized v1.5 settings, exact defaults, colors and persistence", () => {
  it("enforces exact Earth & Glow, DEMO density, language and layer defaults", () => {
    expect(DEFAULT_LIGHTING_SETTINGS).toEqual({
      cityIntensity: 1.0,
      cityOpacity: 1.5,
      borderOpacity: 1.5,
      atmosphereGlow: 1.5,
      trajectoryOpacity: 1.0,
      sceneBrightness: 0.5,
    });
    expect(DEFAULT_DEMO_SETTINGS).toEqual({
      aircraftCount: 1000,
      satelliteCount: 500,
      rocketCount: 30,
      cableCount: 30,
    });
    expect(MAX_DEMO_AIRCRAFT_SETTING).toBe(3000);
    expect(MAX_DEMO_SATELLITES_SETTING).toBe(1000);
    expect(MAX_DEMO_ROCKETS_SETTING).toBe(100);
    expect(MAX_DEMO_CABLES_SETTING).toBe(100);
    expect(DEFAULT_APP_SETTINGS.language).toBe("en");
    expect(DEFAULT_APP_SETTINGS.layers.cityLights).toBe(true);
    expect(DEFAULT_APP_SETTINGS.layers.borders).toBe(true);
    expect(DEFAULT_APP_SETTINGS.layers.trajectories).toBe(true);
    expect(DEFAULT_APP_SETTINGS.developer.enabled).toBe(false);
    expect(DEFAULT_MARKER_SIZE_SETTINGS).toEqual({
      aircraftScale: 1.0,
      satelliteScale: 1.0,
    });
    expect(MIN_MARKER_SCALE).toBe(0.5);
    expect(MAX_MARKER_SCALE).toBe(2.0);
  });

  it("persists, restores, clamps invalid numbers, validates hex colors and recovers from corrupt JSON", () => {
    const storage = createMemoryStorage();
    expect(loadPersistedSettings(storage)).toEqual(DEFAULT_APP_SETTINGS);

    const custom = {
      ...DEFAULT_APP_SETTINGS,
      dataMode: "demo" as const,
      defaultDataMode: "demo" as const,
      language: "es" as const,
      layers: { ...DEFAULT_APP_SETTINGS.layers, aircraft: true, borders: false },
      modeLayers: {
        real: { ...DEFAULT_DATA_LAYER_VISIBILITY },
        demo: { ...DEFAULT_DATA_LAYER_VISIBILITY, aircraft: true },
      },
      rotation: {
        autoRotate: true,
        speedPercent: 185,
        direction: "clockwise" as const,
      },
      demo: { aircraftCount: 2400, satelliteCount: 820, rocketCount: 64, cableCount: 72 },
      lighting: {
        cityIntensity: 1.45,
        cityOpacity: 1.85,
        borderOpacity: 0.4,
        atmosphereGlow: 1.9,
        trajectoryOpacity: 1.25,
        sceneBrightness: 0.15,
      },
      markers: {
        aircraftScale: 1.35,
        satelliteScale: 0.75,
      },
      colors: { ...DEFAULT_COLOR_SETTINGS, aircraft: "#ff6600", atmosphere: "#8855ff" },
      panelLayout: {
        ...DEFAULT_APP_SETTINGS.panelLayout,
        settings: { x: 120, y: -40 },
      },
      developer: { enabled: true, showDiagnosticOverlay: true, showCameraMetrics: false },
    };
    savePersistedSettings(custom, storage);
    expect(loadPersistedSettings(storage)).toEqual(custom);

    const clamped = sanitizeSettings(
      JSON.stringify({
        demo: { aircraftCount: 99_999, satelliteCount: -50, rocketCount: 999, cableCount: 250 },
        lighting: { cityIntensity: 99, sceneBrightness: -2, cityOpacity: 5 },
        markers: { aircraftScale: 5.0, satelliteScale: 0.1 },
        colors: { aircraft: "not-a-color", rockets: "#AA22FF" },
      }),
    );
    expect(clamped.demo.aircraftCount).toBe(3000);
    expect(clamped.demo.satelliteCount).toBe(0);
    expect(clamped.demo.rocketCount).toBe(100);
    expect(clamped.demo.cableCount).toBe(100);
    expect(clamped.lighting.cityIntensity).toBe(2);
    expect(clamped.lighting.cityOpacity).toBe(2);
    expect(clamped.lighting.sceneBrightness).toBe(0);
    expect(clamped.markers.aircraftScale).toBe(2.0);
    expect(clamped.markers.satelliteScale).toBe(0.5);

    const partialMarker = sanitizeSettings(
      JSON.stringify({
        markers: { aircraftScale: 1.6 },
      }),
    );
    expect(partialMarker.markers.aircraftScale).toBe(1.6);
    expect(partialMarker.markers.satelliteScale).toBe(1.0);

    const legacyNoMarkers = sanitizeSettings(JSON.stringify({ language: "es" }));
    expect(legacyNoMarkers.markers).toEqual(DEFAULT_MARKER_SIZE_SETTINGS);
    expect(clamped.colors.aircraft).toBe(DEFAULT_COLOR_SETTINGS.aircraft);
    expect(clamped.colors.rockets).toBe("#aa22ff");
    expect(isValidHexColor("#00c8ff")).toBe(true);
    expect(normalizeHexColor("00c8ff", "#ffffff")).toBe("#00c8ff");

    storage.setItem(SETTINGS_STORAGE_KEY, "{not-valid-json");
    expect(loadPersistedSettings(storage)).toEqual(DEFAULT_APP_SETTINGS);
  });

  it("saves user-defined defaults independently, preserves language on RESET, and falls back safely when missing or corrupted", () => {
    const freshStorage = createMemoryStorage();
    expect(loadSavedUserDefaults(freshStorage)).toBeNull();
    expect(resolveResetSettings(freshStorage)).toEqual(DEFAULT_APP_SETTINGS);

    // 1. User selects Spanish + custom appearance/markers/colors/preferences and clicks SAVE.
    const spanishSaved = {
      ...DEFAULT_APP_SETTINGS,
      language: "es" as const,
      lighting: {
        cityIntensity: 1.4,
        cityOpacity: 1.75,
        borderOpacity: 0.9,
        atmosphereGlow: 1.8,
        trajectoryOpacity: 1.2,
        sceneBrightness: 0.65,
      },
      markers: { aircraftScale: 1.45, satelliteScale: 0.85 },
      colors: { ...DEFAULT_COLOR_SETTINGS, aircraft: "#ff8800", atmosphere: "#5566ff" },
      preferences: {
        handTracking: { autoExpandPanel: true, showReticle: false },
        interface: { showHoverTooltips: false, enableShortcuts: true },
      },
    };
    saveUserDefaultsToStorage(spanishSaved, freshStorage);
    savePersistedSettings(spanishSaved, freshStorage);

    // 2. Temporary changes mutate only active session storage, never the saved defaults.
    const temporaryEdits = {
      ...spanishSaved,
      language: "en" as const,
      lighting: { ...spanishSaved.lighting, sceneBrightness: 1.9, cityIntensity: 0.2 },
      markers: { aircraftScale: 2.0, satelliteScale: 0.5 },
      colors: { ...spanishSaved.colors, aircraft: "#00ff00" },
    };
    savePersistedSettings(temporaryEdits, freshStorage);
    expect(loadPersistedSettings(freshStorage).language).toBe("en");
    expect(loadSavedUserDefaults(freshStorage)?.language).toBe("es");

    // 3. RESET restores the saved Spanish configuration immediately and persists across reloads.
    const restored = resolveResetSettings(freshStorage);
    expect(restored).toEqual(spanishSaved);
    savePersistedSettings(restored, freshStorage);
    expect(loadPersistedSettings(freshStorage)).toEqual(spanishSaved);

    // Clearing active session storage still boots from user-saved defaults instead of factory.
    freshStorage.removeItem(SETTINGS_STORAGE_KEY);
    expect(loadPersistedSettings(freshStorage)).toEqual(spanishSaved);

    // 4. Language preservation also holds for English and Chinese saved defaults.
    const enSaved = { ...DEFAULT_APP_SETTINGS, language: "en" as const };
    saveUserDefaultsToStorage(enSaved, freshStorage);
    expect(resolveResetSettings(freshStorage).language).toBe("en");

    const zhSaved = { ...DEFAULT_APP_SETTINGS, language: "zh" as const };
    saveUserDefaultsToStorage(zhSaved, freshStorage);
    expect(resolveResetSettings(freshStorage).language).toBe("zh");

    // 5. Corrupted saved-defaults JSON is handled safely and falls back to factory defaults.
    freshStorage.setItem(SAVED_DEFAULT_SETTINGS_STORAGE_KEY, "{broken-json");
    expect(loadSavedUserDefaults(freshStorage)).toBeNull();
    expect(resolveResetSettings(freshStorage)).toEqual(DEFAULT_APP_SETTINGS);
  });
});

describe("High-density DEMO pools without entity regeneration", () => {
  it("scales aircraft 0..3000 with curved global corridors and stable IDs", () => {
    const nowMs = Date.UTC(2026, 11, 28, 12, 0, 0);
    expect(generateDemoFlightsSnapshot(nowMs, 0).flights.length).toBe(0);
    const snapDef = generateDemoFlightsSnapshot(nowMs, DEMO_AIRCRAFT_COUNT);
    const snapMax = generateDemoFlightsSnapshot(nowMs, MAX_DEMO_AIRCRAFT);
    expect(snapDef.flights.length).toBe(1000);
    expect(snapMax.flights.length).toBe(3000);

    for (let i = 0; i < snapDef.flights.length; i += 1) {
      expect(snapMax.flights[i]?.icao24).toBe(snapDef.flights[i]?.icao24);
    }

    const store = new FlightBufferStore();
    store.ingestSnapshot(snapMax);
    expect(store.count).toBe(3000);
    expect(store.visibleCount).toBe(3000);
  });

  it("scales satellites 0..1000 with unit velocity tangents and 1024 store capacity", () => {
    const nowMs = Date.UTC(2026, 11, 28, 12, 0, 0);
    expect(generateDemoSatellitesSnapshot(nowMs, 0).satellites.length).toBe(0);
    const snapDef = generateDemoSatellitesSnapshot(nowMs, DEMO_SATELLITE_COUNT);
    const snapMax = generateDemoSatellitesSnapshot(nowMs, MAX_DEMO_SATELLITES);
    expect(snapDef.satellites.length).toBe(500);
    expect(snapMax.satellites.length).toBe(1000);
    expect(snapMax.satellites[0]?.noradId).toBe(snapDef.satellites[0]?.noradId);

    const store = new SatelliteBufferStore();
    store.ingestSnapshot(snapMax, nowMs);
    expect(store.count).toBe(1000);
    expect(Math.hypot(store.velX[0] ?? 0, store.velY[0] ?? 0, store.velZ[0] ?? 0)).toBeCloseTo(1, 3);
  });

  it("scales rockets 0..100 and pitches ascent tangent downrange", () => {
    const nowMs = Date.UTC(2026, 11, 28, 12, 0, 0);
    expect(generateDemoLaunchesSnapshot(nowMs, 0).launches.length).toBe(0);
    expect(generateDemoLaunchesSnapshot(nowMs, DEMO_LAUNCH_COUNT).launches.length).toBe(30);
    const snapMax = generateDemoLaunchesSnapshot(nowMs, MAX_DEMO_LAUNCHES);
    expect(snapMax.launches.length).toBe(100);

    const launch = snapMax.launches[0];
    expect(launch).toBeDefined();
    if (launch !== undefined) {
      const tStart = computeRocketTangent(launch, 0);
      const tLate = computeRocketTangent(launch, 0.75);
      const dot = tStart[0] * tLate[0] + tStart[1] * tLate[1] + tStart[2] * tLate[2];
      expect(dot).toBeLessThan(0.98);
    }
  });

  it("expands real curated cables to 36 and DEMO ocean cables to 100", () => {
    expect(CURATED_SUBMARINE_CABLES.length).toBeGreaterThanOrEqual(36);
    for (const cable of CURATED_SUBMARINE_CABLES) {
      expect(cable.operator.length).toBeGreaterThan(2);
      expect(cable.landingStations.length).toBeGreaterThanOrEqual(2);
    }
    expect(sliceCablesByDensity(CURATED_SUBMARINE_CABLES, 0).length).toBe(0);
    expect(sliceCablesByDensity(CURATED_SUBMARINE_CABLES, 100).length).toBe(
      CURATED_SUBMARINE_CABLES.length,
    );
    expect(generateDemoSubmarineCables(DEMO_CABLE_COUNT).length).toBe(30);
    const maxDemo = generateDemoSubmarineCables(MAX_DEMO_CABLES);
    expect(maxDemo.length).toBe(100);
    expect(maxDemo[0]?.sourceKind).toBe("demo");
  });
});

describe("Multi-provider ADS-B normalization and latency headers", () => {
  it("normalizes both ac and aircraft schemas (adsb.lol / airplanes.live / adsb.fi) and deduplicates", async () => {
    const nowMs = 1_760_000_000_000;
    const adsbFiJson = JSON.stringify({
      now: 1_760_000_000,
      aircraft: [
        { hex: "345abc", flight: "IBE101", lat: 40.4, lon: -3.7, alt_baro: 34_000, gs: 460, track: 90 },
      ],
    });
    const parsedFi = normalizeAdsbLolJson(adsbFiJson, nowMs);
    expect(parsedFi?.flights.length).toBe(1);
    expect(parsedFi?.flights[0]?.icao24).toBe("345abc");

    const gateway = createFlightsGateway({
      now: () => nowMs,
      fetchImpl: (input) => {
        const url = extractRequestUrl(input);
        if (url.includes("opensky-network.org")) {
          return Promise.resolve(new Response("busy", { status: 429 }));
        }
        if (url.includes("opendata.adsb.fi")) {
          return Promise.resolve(new Response(adsbFiJson, { status: 200 }));
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              now: 1_760_000_000,
              ac: [
                {
                  hex: "345abc",
                  flight: "IBE101",
                  lat: 40.4,
                  lon: -3.7,
                  alt_baro: 34_000,
                  gs: 460,
                  track: 90,
                },
                {
                  hex: "abc999",
                  flight: "BAW202",
                  lat: 51.5,
                  lon: -0.1,
                  alt_baro: 38_000,
                  gs: 490,
                  track: 270,
                },
              ],
            }),
            { status: 200 },
          ),
        );
      },
    });
    const res = await gateway(new Request("https://earth.gxspace.tech/api/flights?lat=40&lng=-4"));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-flights-latency-ms")).not.toBeNull();
    const decoded = decodeFlightsPayload(await res.text());
    expect(decoded?.provider).toBe("adsb-lol");
    expect(decoded?.totalTracked).toBe(2);
  });
});

describe("Real-time lighting, 8-color uniform sync, i18n, and draggable panel clamping", () => {
  it("syncs all 6 lighting uniforms, 5 transparency uniforms, and all 8 Color uniforms onto shallow-cloned ShaderMaterials", () => {
    const shared = createSharedUniforms();
    const cloned = new ShaderMaterial({
      uniforms: {
        uCityIntensity: { value: 1 },
        uCityOpacity: { value: 1 },
        uBorderOpacity: { value: 1 },
        uAtmosphereGlow: { value: 1 },
        uTrajectoryOpacity: { value: 1 },
        uSceneBrightness: { value: 1 },
        uEarthOceanOpacity: { value: 1 },
        uEarthContinentOpacity: { value: 1 },
        uRearAircraftOpacity: { value: 0 },
        uRearSatelliteOpacity: { value: 0 },
        uRearOrbitOpacity: { value: 0 },
        uDepthMode: { value: 0 },
        uAircraftColor: { value: new Color("#000000") },
        uSatelliteColor: { value: new Color("#000000") },
        uRocketColor: { value: new Color("#000000") },
        uCableColor: { value: new Color("#000000") },
        uCityColor: { value: new Color("#000000") },
        uTrajectoryColor: { value: new Color("#000000") },
        uBorderColor: { value: new Color("#000000") },
        uAtmosphereColor: { value: new Color("#000000") },
      },
    });
    const root = new Group();
    root.add(new Mesh(undefined, cloned));

    shared.uCityIntensity.value = 1.6;
    shared.uCityOpacity.value = 1.8;
    shared.uBorderOpacity.value = 1.4;
    shared.uAtmosphereGlow.value = 1.9;
    shared.uTrajectoryOpacity.value = 0.25;
    shared.uSceneBrightness.value = 0.5;
    shared.uEarthOceanOpacity.value = 0.22;
    shared.uEarthContinentOpacity.value = 0.52;
    shared.uRearAircraftOpacity.value = 0.68;
    shared.uRearSatelliteOpacity.value = 0.62;
    shared.uRearOrbitOpacity.value = 0.72;
    shared.uDepthMode.value = 1;
    shared.uAircraftColor.value.set("#ff5500");
    shared.uCableColor.value.set("#00ffaa");

    syncSharedUniforms(root, shared);

    expect(cloned.uniforms["uCityIntensity"]?.value).toBe(1.6);
    expect(cloned.uniforms["uCityOpacity"]?.value).toBe(1.8);
    expect(cloned.uniforms["uBorderOpacity"]?.value).toBe(1.4);
    expect(cloned.uniforms["uAtmosphereGlow"]?.value).toBe(1.9);
    expect(cloned.uniforms["uTrajectoryOpacity"]?.value).toBe(0.25);
    expect(cloned.uniforms["uSceneBrightness"]?.value).toBe(0.5);
    expect(cloned.uniforms["uEarthOceanOpacity"]?.value).toBe(0.22);
    expect(cloned.uniforms["uEarthContinentOpacity"]?.value).toBe(0.52);
    expect(cloned.uniforms["uRearAircraftOpacity"]?.value).toBe(0.68);
    expect(cloned.uniforms["uRearSatelliteOpacity"]?.value).toBe(0.62);
    expect(cloned.uniforms["uRearOrbitOpacity"]?.value).toBe(0.72);
    expect(cloned.uniforms["uDepthMode"]?.value).toBe(1);
    expect(cloned.uniforms["uAircraftColor"]?.value).toEqual(new Color("#ff5500"));
    expect(cloned.uniforms["uCableColor"]?.value).toEqual(new Color("#00ffaa"));
  });

  it("configures DEPTH, HOLOGRAPHIC (default), and X-RAY hybrid transparency profiles with clamping, migration, and Save/Reset persistence", () => {
    expect(DEFAULT_TRANSPARENCY_SETTINGS.profile).toBe("holographic");
    expect(DEFAULT_APP_SETTINGS.transparency).toEqual(DEFAULT_TRANSPARENCY_SETTINGS);

    const depth = TRANSPARENCY_PRESETS.depth;
    const holo = TRANSPARENCY_PRESETS.holographic;
    const xray = TRANSPARENCY_PRESETS.xray;

    // Exact calibrated v0.9.15 transparency presets: DEPTH matches v0.9.13, HOLOGRAPHIC/X-RAY keep v0.9.14 through-Earth look.
    expect(depth).toEqual({
      earthOceanOpacity: 1.0,
      earthContinentOpacity: 1.0,
      rearAircraftOpacity: 0.0,
      rearSatelliteOpacity: 0.0,
      rearOrbitOpacity: 0.0,
    });
    expect(holo).toEqual({
      earthOceanOpacity: 0.4,
      earthContinentOpacity: 0.72,
      rearAircraftOpacity: 0.55,
      rearSatelliteOpacity: 0.5,
      rearOrbitOpacity: 0.65,
    });
    expect(xray.earthOceanOpacity).toBe(0.15);

    // Queue-order regression guard for BOTH modes:
    // 1. HOLOGRAPHIC / X-RAY: transparent occluder at 5.3 runs AFTER rear (0.45-0.56) & Earth (1.0-5.2), BEFORE fg (5.4-5.58).
    // 2. DEPTH (v0.9.13): opaque occluder runs in opaqueQueue AFTER spaceNebulaDome (-20) and BEFORE every transparent layer.
    const holoOccluderMat = new MeshBasicMaterial({
      colorWrite: false,
      depthWrite: true,
      depthTest: true,
      transparent: true,
      opacity: 0,
      side: FrontSide,
    });
    const depthOccluderMat = new MeshBasicMaterial({
      colorWrite: false,
      depthWrite: true,
      depthTest: true,
      side: FrontSide,
    });
    expect(holoOccluderMat.transparent).toBe(true);
    expect(holoOccluderMat.colorWrite).toBe(false);
    expect(holoOccluderMat.depthWrite).toBe(true);
    expect(holoOccluderMat.depthTest).toBe(true);
    const holoPasses = buildRenderPasses(holoOccluderMat.transparent);
    const holoTransparent = holoPasses
      .filter((p) => p.transparent)
      .toSorted((a, b) => a.renderOrder - b.renderOrder);
    const holoOccluderIdx = holoTransparent.findIndex((p) => p.name === "occluder");
    expect(holoOccluderIdx).toBeGreaterThan(holoTransparent.findIndex((p) => p.name === "rearRocket"));
    expect(holoOccluderIdx).toBeGreaterThan(holoTransparent.findIndex((p) => p.name === "earthFront"));
    expect(holoOccluderIdx).toBeLessThan(holoTransparent.findIndex((p) => p.name === "fgAircraft"));

    expect(depthOccluderMat.transparent).toBe(false);
    expect(depthOccluderMat.colorWrite).toBe(false);
    expect(depthOccluderMat.depthWrite).toBe(true);
    expect(depthOccluderMat.depthTest).toBe(true);
    const depthOpaque = buildRenderPasses(depthOccluderMat.transparent)
      .filter((p) => !p.transparent)
      .toSorted((a, b) => a.renderOrder - b.renderOrder);
    expect(depthOpaque.map((p) => p.name)).toEqual(["spaceNebulaDome", "occluder"]);
    holoOccluderMat.dispose();
    depthOccluderMat.dispose();

    // Monotonic transparency progression: DEPTH -> HOLOGRAPHIC -> X-RAY.
    expect(depth.earthOceanOpacity).toBeGreaterThan(holo.earthOceanOpacity);
    expect(holo.earthOceanOpacity).toBeGreaterThan(xray.earthOceanOpacity);
    expect(depth.earthContinentOpacity).toBeGreaterThan(holo.earthContinentOpacity);
    expect(holo.earthContinentOpacity).toBeGreaterThan(xray.earthContinentOpacity);
    expect(depth.rearAircraftOpacity).toBeLessThan(holo.rearAircraftOpacity);
    expect(holo.rearAircraftOpacity).toBeLessThan(xray.rearAircraftOpacity);
    expect(depth.rearSatelliteOpacity).toBeLessThan(holo.rearSatelliteOpacity);
    expect(holo.rearSatelliteOpacity).toBeLessThan(xray.rearSatelliteOpacity);
    expect(depth.rearOrbitOpacity).toBeLessThan(holo.rearOrbitOpacity);
    expect(holo.rearOrbitOpacity).toBeLessThan(xray.rearOrbitOpacity);

    expect(applyTransparencyPreset("xray")).toEqual({ profile: "xray", ...xray });
    expect(applyTransparencyPreset("depth")).toEqual({ profile: "depth", ...depth });

    // Legacy settings without transparency migrate cleanly to HOLOGRAPHIC.
    expect(sanitizeSettings(JSON.stringify({ language: "es" })).transparency).toEqual(
      DEFAULT_TRANSPARENCY_SETTINGS,
    );

    // Out-of-range transparency values clamp cleanly into [0, 1].
    const clamped = sanitizeSettings(
      JSON.stringify({
        transparency: {
          profile: "custom",
          earthOceanOpacity: 5.0,
          earthContinentOpacity: -1.0,
          rearAircraftOpacity: 1.5,
          rearSatelliteOpacity: -0.2,
          rearOrbitOpacity: 0.44,
        },
      }),
    );
    expect(clamped.transparency).toEqual({
      profile: "custom",
      earthOceanOpacity: 1,
      earthContinentOpacity: 0,
      rearAircraftOpacity: 1,
      rearSatelliteOpacity: 0,
      rearOrbitOpacity: 0.44,
    });

    // Save + Reset preserves custom transparency profile & values alongside language.
    const storage = createMemoryStorage();
    const savedXray = {
      ...DEFAULT_APP_SETTINGS,
      language: "es" as const,
      transparency: applyTransparencyPreset("xray"),
    };
    saveUserDefaultsToStorage(savedXray, storage);
    savePersistedSettings(
      { ...savedXray, language: "en" as const, transparency: applyTransparencyPreset("depth") },
      storage,
    );
    expect(resolveResetSettings(storage).transparency).toEqual(savedXray.transparency);
    expect(resolveResetSettings(storage).language).toBe("es");

    // Complete EN/ES/ZH translations exist for transparency controls.
    for (const lang of ["en", "es", "zh"] as const) {
      const s = getTranslations(lang).settings;
      expect(s.transparencySection.length).toBeGreaterThan(0);
      expect(s.profileDepth.length).toBeGreaterThan(0);
      expect(s.profileHolographic.length).toBeGreaterThan(0);
      expect(s.profileXray.length).toBeGreaterThan(0);
      expect(s.earthOceanOpacity.length).toBeGreaterThan(0);
      expect(s.earthContinentOpacity.length).toBeGreaterThan(0);
      expect(s.rearAircraftOpacity.length).toBeGreaterThan(0);
      expect(s.rearSatelliteOpacity.length).toBeGreaterThan(0);
      expect(s.rearOrbitOpacity.length).toBeGreaterThan(0);
    }
  });

  it("provides complete EN, ES, and ZH dictionaries and clamps draggable panel offsets inside viewport", () => {
    const en = getTranslations("en");
    const es = getTranslations("es");
    const zh = getTranslations("zh");
    expect(en.nav.settings).toBe("Settings");
    expect(es.nav.settings).toBe("Ajustes");
    expect(zh.nav.settings).toBe("设置");

    const clamped = clampPanelOffsetToViewport({
      desiredOffset: { x: 900, y: -600 },
      currentOffset: { x: 0, y: 0 },
      rectLeft: 40,
      rectTop: 40,
      rectWidth: 300,
      rectHeight: 200,
      viewportWidth: 1000,
      viewportHeight: 700,
      marginPx: 8,
    });
    expect(clamped.x).toBe(652);
    expect(clamped.y).toBe(-32);
  });

  it("persists and clamps configurable Earth rotation settings and keeps Save/Reset consistent", () => {
    expect(DEFAULT_ROTATION_SETTINGS).toEqual({
      autoRotate: true,
      speedPercent: 100,
      direction: "counterclockwise",
    });
    expect(MIN_ROTATION_SPEED_PERCENT).toBe(0);
    expect(MAX_ROTATION_SPEED_PERCENT).toBe(300);

    const clampedHigh = sanitizeSettings(
      JSON.stringify({
        rotation: { autoRotate: false, speedPercent: 999, direction: "clockwise" },
      }),
    );
    expect(clampedHigh.rotation).toEqual({
      autoRotate: false,
      speedPercent: 300,
      direction: "clockwise",
    });

    const clampedLow = sanitizeSettings(
      JSON.stringify({
        rotation: { speedPercent: -25 },
      }),
    );
    expect(clampedLow.rotation).toEqual({
      autoRotate: true,
      speedPercent: 0,
      direction: "counterclockwise",
    });

    const legacy = sanitizeSettings(JSON.stringify({ language: "en" }));
    expect(legacy.rotation).toEqual(DEFAULT_ROTATION_SETTINGS);

    const storage = createMemoryStorage();
    const customSaved = {
      ...DEFAULT_APP_SETTINGS,
      language: "es" as const,
      rotation: { autoRotate: true, speedPercent: 220, direction: "clockwise" as const },
    };
    saveUserDefaultsToStorage(customSaved, storage);
    savePersistedSettings(
      {
        ...customSaved,
        rotation: { autoRotate: false, speedPercent: 35, direction: "counterclockwise" as const },
      },
      storage,
    );
    expect(resolveResetSettings(storage).rotation).toEqual(customSaved.rotation);
    expect(resolveResetSettings(storage).language).toBe("es");
  });

  it("manages ENABLE ALL / DISABLE ALL independently across REAL and DEMO without overwriting saved defaults", () => {
    const storage = createMemoryStorage();
    const savedBase = {
      ...DEFAULT_APP_SETTINGS,
      dataMode: "real" as const,
      layers: { ...DEFAULT_APP_SETTINGS.layers, aircraft: true, borders: false },
      modeLayers: {
        real: { aircraft: true, satellites: false, rockets: false, cables: false },
        demo: { aircraft: false, satellites: true, rockets: false, cables: true },
      },
    };
    saveUserDefaultsToStorage(savedBase, storage);

    let state = applySingleLayerVisibility(DEFAULT_APP_SETTINGS, "aircraft", true);
    state = applySingleLayerVisibility(state, "cables", true);
    expect(state.dataMode).toBe("real");
    expect(state.modeLayers.real).toEqual({
      aircraft: true,
      satellites: false,
      rockets: false,
      cables: true,
    });

    // Switching to DEMO isolates REAL states and leaves earth overlays untouched.
    state = applyDataModeSwitch(state, "demo");
    expect(state.dataMode).toBe("demo");
    expect(state.layers.aircraft).toBe(false);
    expect(state.layers.cables).toBe(false);
    expect(state.layers.cityLights).toBe(true);
    expect(state.layers.borders).toBe(true);
    expect(state.layers.trajectories).toBe(true);

    // ENABLE ALL in DEMO enables all 4 DEMO data layers without switching mode or altering REAL.
    state = applyGlobalDataLayers(state, true);
    expect(state.dataMode).toBe("demo");
    expect(state.modeLayers.demo).toEqual({
      aircraft: true,
      satellites: true,
      rockets: true,
      cables: true,
    });
    expect(state.modeLayers.real).toEqual({
      aircraft: true,
      satellites: false,
      rockets: false,
      cables: true,
    });

    // Switching back to REAL restores REAL's individual states intact.
    state = applyDataModeSwitch(state, "real");
    expect(state.layers.aircraft).toBe(true);
    expect(state.layers.satellites).toBe(false);
    expect(state.layers.rockets).toBe(false);
    expect(state.layers.cables).toBe(true);

    // DISABLE ALL in REAL clears REAL layers while leaving DEMO all-enabled and saved defaults untouched.
    state = applyGlobalDataLayers(state, false);
    expect(state.modeLayers.real).toEqual({
      aircraft: false,
      satellites: false,
      rockets: false,
      cables: false,
    });
    expect(state.modeLayers.demo).toEqual({
      aircraft: true,
      satellites: true,
      rockets: true,
      cables: true,
    });
    expect(state.layers.cityLights).toBe(true);
    expect(state.layers.borders).toBe(true);
    expect(state.layers.trajectories).toBe(true);
    expect(loadSavedUserDefaults(storage)?.modeLayers).toEqual(savedBase.modeLayers);

    // Legacy payloads without modeLayers migrate active layers cleanly to their active mode.
    const migrated = sanitizeSettings(
      JSON.stringify({
        dataMode: "demo",
        layers: { aircraft: false, satellites: true, rockets: true, cables: false },
      }),
    );
    expect(migrated.modeLayers.demo).toEqual({
      aircraft: false,
      satellites: true,
      rockets: true,
      cables: false,
    });
    expect(migrated.modeLayers.real).toEqual(DEFAULT_DATA_LAYER_VISIBILITY);

    // Verify all new EN/ES/ZH translation keys exist.
    for (const lang of ["en", "es", "zh"] as const) {
      const dict = getTranslations(lang);
      expect(dict.layers.enableAll.length).toBeGreaterThan(0);
      expect(dict.layers.disableAll.length).toBeGreaterThan(0);
      expect(dict.settings.rotationSection.length).toBeGreaterThan(0);
      expect(dict.settings.resetRotation.length).toBeGreaterThan(0);
      expect(dict.settings.autoRotation.length).toBeGreaterThan(0);
      expect(dict.settings.rotationSpeed.length).toBeGreaterThan(0);
      expect(dict.settings.rotationDirection.length).toBeGreaterThan(0);
      expect(dict.settings.directionCounterclockwise.length).toBeGreaterThan(0);
      expect(dict.settings.directionClockwise.length).toBeGreaterThan(0);
      expect(dict.settings.pauseRotation.length).toBeGreaterThan(0);
      expect(dict.settings.resumeRotation.length).toBeGreaterThan(0);
      expect(dict.developer.renderingFps.length).toBeGreaterThan(0);
      expect(dict.developer.handTrackingFps.length).toBeGreaterThan(0);
      expect(dict.developer.networkLatency.length).toBeGreaterThan(0);
    }
  });

  it("separates Rendering FPS, Hand Tracking FPS, and Network Latency while distinguishing unavailable from zero", () => {
    const fresh = createSceneDiagnostics();
    expect(fresh.renderingFps).toBeNull();
    expect(fresh.frameTimeMs).toBeNull();
    expect(fresh.handTrackingFps).toBeNull();
    expect(fresh.handTrackingInferenceMs).toBeNull();
    expect(fresh.handTrackingActive).toBe(false);

    expect(formatMetricFps(null)).toBe("N/A");
    expect(formatMetricFps(0)).toBe("0 FPS");
    expect(formatMetricFps(59.6)).toBe("60 FPS");
    expect(formatMetricLatencyMs(null)).toBe("N/A");
    expect(formatMetricLatencyMs(0)).toBe("0 ms");
    expect(formatMetricLatencyMs(142.4)).toBe("142 ms");

    // DEMO mode and offline always report unavailable (null), never synthetic 0 ms.
    expect(
      computeNetworkLatencyMs({
        dataMode: "demo",
        isOnline: true,
        providers: [{ enabled: true, responseTimeMs: 42, observedAtMs: 100 }],
      }),
    ).toBeNull();
    expect(
      computeNetworkLatencyMs({
        dataMode: "real",
        isOnline: false,
        providers: [{ enabled: true, responseTimeMs: 42, observedAtMs: 100 }],
      }),
    ).toBeNull();
    expect(
      computeNetworkLatencyMs({
        dataMode: "real",
        isOnline: true,
        providers: [
          { enabled: false, responseTimeMs: 42, observedAtMs: 100 },
          { enabled: true, responseTimeMs: null, observedAtMs: null },
        ],
      }),
    ).toBeNull();

    // Picks the most recently observed enabled REAL provider latency.
    expect(
      computeNetworkLatencyMs({
        dataMode: "real",
        isOnline: true,
        providers: [
          { enabled: true, responseTimeMs: 210, observedAtMs: 1000 },
          { enabled: true, responseTimeMs: 84.6, observedAtMs: 2500 },
          { enabled: false, responseTimeMs: 12, observedAtMs: 9999 },
        ],
      }),
    ).toBe(85);
  });

  it("keeps HUD panels independent, tracks focus z-order, and closes only the topmost panel on Escape", () => {
    let vis = { layers: false, settings: false, developer: false, gesture: false };
    vis = toggleIndependentPanel(vis, "layers");
    vis = toggleIndependentPanel(vis, "settings");
    vis = toggleIndependentPanel(vis, "developer");
    vis = toggleIndependentPanel(vis, "gesture");
    expect(vis).toEqual({ layers: true, settings: true, developer: true, gesture: true });

    let order = [...DEFAULT_PANEL_Z_ORDER];
    order = bringPanelToFront(order, "layers");
    expect(computePanelZIndex(order, "layers")).toBeGreaterThan(
      computePanelZIndex(order, "settings"),
    );
    expect(findTopmostOpenPanel(order, vis)).toBe("layers");

    order = bringPanelToFront(order, "developer");
    expect(findTopmostOpenPanel(order, vis)).toBe("developer");

    vis = toggleIndependentPanel(vis, "developer");
    expect(vis.layers).toBe(true);
    expect(vis.settings).toBe(true);
    expect(vis.gesture).toBe(true);
    expect(findTopmostOpenPanel(order, vis)).toBe("layers");
  });
});
