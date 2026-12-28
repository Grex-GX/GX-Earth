import { Group, Mesh, ShaderMaterial } from "three";
import { describe, expect, it } from "vitest";

import { createSharedUniforms, syncSharedUniforms } from "@/components/earth/holo/uniforms";
import { CURATED_SUBMARINE_CABLES } from "@/lib/cables/curated-cables";
import { sliceCablesByDensity } from "@/lib/cables/useSubmarineCables";
import { generateDemoFlightsSnapshot, MAX_DEMO_AIRCRAFT } from "@/lib/flights/demo-flights";
import { FlightBufferStore } from "@/lib/flights/flight-store";
import { generateDemoLaunchesSnapshot, MAX_DEMO_LAUNCHES } from "@/lib/rockets/demo-launches";
import { computeRocketTangent } from "@/lib/rockets/trajectory";
import { generateDemoSatellitesSnapshot, MAX_DEMO_SATELLITES } from "@/lib/satellites/demo-satellites";
import { SatelliteBufferStore } from "@/lib/satellites/satellite-store";
import {
  DEFAULT_APP_SETTINGS,
  loadPersistedSettings,
  sanitizeSettings,
  savePersistedSettings,
  SETTINGS_STORAGE_KEY,
} from "@/lib/settings/config-store";
import type { StorageLike } from "@/lib/settings/config-store";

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

describe("Centralized persistent configuration store", () => {
  it("persists, restores, clamps invalid numbers, and recovers from corrupt JSON", () => {
    const storage = createMemoryStorage();
    expect(loadPersistedSettings(storage)).toEqual(DEFAULT_APP_SETTINGS);

    const custom = {
      ...DEFAULT_APP_SETTINGS,
      dataMode: "demo" as const,
      layers: { ...DEFAULT_APP_SETTINGS.layers, aircraft: true, borders: false },
      demo: { aircraftCount: 640, satelliteCount: 320, rocketCount: 18, cableDensity: 60 },
      lighting: {
        cityIntensity: 1.45,
        cityOpacity: 0.85,
        borderOpacity: 0.4,
        atmosphereGlow: 1.3,
        trajectoryOpacity: 0.75,
        sceneBrightness: 1.15,
      },
    };
    savePersistedSettings(custom, storage);
    expect(loadPersistedSettings(storage)).toEqual(custom);

    const clamped = sanitizeSettings(
      JSON.stringify({
        demo: { aircraftCount: 99_999, satelliteCount: -50, rocketCount: 999, cableDensity: 250 },
        lighting: { cityIntensity: 99, sceneBrightness: 0.01 },
      }),
    );
    expect(clamped.demo.aircraftCount).toBe(1000);
    expect(clamped.demo.satelliteCount).toBe(0);
    expect(clamped.demo.rocketCount).toBe(24);
    expect(clamped.demo.cableDensity).toBe(100);
    expect(clamped.lighting.cityIntensity).toBe(2);
    expect(clamped.lighting.sceneBrightness).toBe(0.5);

    storage.setItem(SETTINGS_STORAGE_KEY, "{not-valid-json");
    expect(loadPersistedSettings(storage)).toEqual(DEFAULT_APP_SETTINGS);
  });
});

describe("Scalable DEMO pools without entity regeneration", () => {
  it("scales aircraft 0..1000 while keeping existing entity IDs stable and performant", () => {
    const nowMs = Date.UTC(2026, 11, 28, 12, 0, 0);
    expect(generateDemoFlightsSnapshot(nowMs, 0).flights.length).toBe(0);
    const snap180 = generateDemoFlightsSnapshot(nowMs, 180);
    const snap1000 = generateDemoFlightsSnapshot(nowMs, MAX_DEMO_AIRCRAFT);
    expect(snap180.flights.length).toBe(180);
    expect(snap1000.flights.length).toBe(1000);

    for (let i = 0; i < snap180.flights.length; i += 1) {
      expect(snap1000.flights[i]?.icao24).toBe(snap180.flights[i]?.icao24);
    }

    const store = new FlightBufferStore();
    store.ingestSnapshot(snap1000);
    expect(store.count).toBe(1000);
    expect(store.visibleCount).toBe(1000);
  });

  it("scales satellites 0..500 with valid unit orbital velocity tangents", () => {
    const nowMs = Date.UTC(2026, 11, 28, 12, 0, 0);
    expect(generateDemoSatellitesSnapshot(nowMs, 0).satellites.length).toBe(0);
    const snap60 = generateDemoSatellitesSnapshot(nowMs, 60);
    const snap500 = generateDemoSatellitesSnapshot(nowMs, MAX_DEMO_SATELLITES);
    expect(snap60.satellites.length).toBe(60);
    expect(snap500.satellites.length).toBe(500);
    expect(snap500.satellites[0]?.noradId).toBe(snap60.satellites[0]?.noradId);

    const store = new SatelliteBufferStore();
    store.ingestSnapshot(snap500, nowMs);
    expect(store.count).toBe(500);
    const vx = store.velX[0] ?? 0;
    const vy = store.velY[0] ?? 0;
    const vz = store.velZ[0] ?? 0;
    expect(Math.hypot(vx, vy, vz)).toBeCloseTo(1, 3);
  });

  it("scales rockets 0..24 and pitches ascent tangent downrange along gravity turn", () => {
    const nowMs = Date.UTC(2026, 11, 28, 12, 0, 0);
    expect(generateDemoLaunchesSnapshot(nowMs, 0).launches.length).toBe(0);
    const snap24 = generateDemoLaunchesSnapshot(nowMs, MAX_DEMO_LAUNCHES);
    expect(snap24.launches.length).toBe(24);

    const launch = snap24.launches[0];
    expect(launch).toBeDefined();
    if (launch !== undefined) {
      const tStart = computeRocketTangent(launch, 0);
      const tLate = computeRocketTangent(launch, 0.75);
      expect(Math.hypot(tStart[0], tStart[1], tStart[2])).toBeCloseTo(1, 3);
      expect(Math.hypot(tLate[0], tLate[1], tLate[2])).toBeCloseTo(1, 3);
      const dot = tStart[0] * tLate[0] + tStart[1] * tLate[1] + tStart[2] * tLate[2];
      // Significant pitchover angle between liftoff and late stage 2 burn.
      expect(dot).toBeLessThan(0.98);
    }
  });

  it("enriches submarine cables with operators, landing stations and density slicing", () => {
    expect(CURATED_SUBMARINE_CABLES.length).toBeGreaterThanOrEqual(22);
    for (const cable of CURATED_SUBMARINE_CABLES) {
      expect(cable.operator.length).toBeGreaterThan(2);
      expect(cable.landingStations.length).toBeGreaterThanOrEqual(2);
    }
    expect(sliceCablesByDensity(CURATED_SUBMARINE_CABLES, 0).length).toBe(0);
    expect(sliceCablesByDensity(CURATED_SUBMARINE_CABLES, 50).length).toBe(11);
    expect(sliceCablesByDensity(CURATED_SUBMARINE_CABLES, 100).length).toBe(CURATED_SUBMARINE_CABLES.length);
  });
});

describe("Real-time lighting uniform propagation", () => {
  it("syncs all 6 lighting uniforms onto shallow-cloned ShaderMaterials", () => {
    const shared = createSharedUniforms();
    const cloned = new ShaderMaterial({
      uniforms: {
        uCityIntensity: { value: 1 },
        uCityOpacity: { value: 1 },
        uBorderOpacity: { value: 1 },
        uAtmosphereGlow: { value: 1 },
        uTrajectoryOpacity: { value: 1 },
        uSceneBrightness: { value: 1 },
      },
    });
    const root = new Group();
    root.add(new Mesh(undefined, cloned));

    shared.uCityIntensity.value = 1.6;
    shared.uCityOpacity.value = 0.4;
    shared.uBorderOpacity.value = 0.2;
    shared.uAtmosphereGlow.value = 1.8;
    shared.uTrajectoryOpacity.value = 0.0;
    shared.uSceneBrightness.value = 1.25;

    syncSharedUniforms(root, shared);

    expect(cloned.uniforms["uCityIntensity"]?.value).toBe(1.6);
    expect(cloned.uniforms["uCityOpacity"]?.value).toBe(0.4);
    expect(cloned.uniforms["uBorderOpacity"]?.value).toBe(0.2);
    expect(cloned.uniforms["uAtmosphereGlow"]?.value).toBe(1.8);
    expect(cloned.uniforms["uTrajectoryOpacity"]?.value).toBe(0.0);
    expect(cloned.uniforms["uSceneBrightness"]?.value).toBe(1.25);
  });
});
