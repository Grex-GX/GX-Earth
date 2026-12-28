import { describe, expect, it } from "vitest";

import {
  DEMO_SATELLITE_COUNT,
  generateDemoSatellitesSnapshot,
} from "@/lib/satellites/demo-satellites";
import {
  propagateSatellite,
  sampleSatelliteOrbitPoints,
  SATELLITE_MAX_RADIUS,
  SATELLITE_MIN_RADIUS,
  satelliteShellRadius,
} from "@/lib/satellites/orbital-math";
import { SatelliteBufferStore } from "@/lib/satellites/satellite-store";
import {
  createSatellitesGateway,
  decodeSatellitesPayload,
  normalizeCelesTrakOmmJson,
} from "@/lib/satellites/server-gateway";

function isStringInput(input: RequestInfo | URL): input is string {
  return typeof input === "string";
}

function getRequestUrl(input: RequestInfo | URL): string {
  if (isStringInput(input)) {
    return input;
  }
  return "url" in input ? input.url : input.href;
}

describe("Phase B satellite orbital propagation and DEMO catalog", () => {
  it("propagates LEO, MEO and GEO DEMO satellites coherently in Earth-fixed coordinates", () => {
    const t0 = Date.UTC(2026, 11, 28, 12, 0, 0);
    const snap = generateDemoSatellitesSnapshot(t0);
    expect(snap.provider).toBe("demo");
    expect(snap.freshness).toBe("demo");
    expect(snap.satellites.length).toBe(DEMO_SATELLITE_COUNT);

    const iss = snap.satellites.find((s) => s.noradId === "DEMO-25544");
    const geo = snap.satellites.find((s) => s.orbitRegime === "GEO");
    expect(iss).toBeDefined();
    expect(geo).toBeDefined();

    if (iss !== undefined && geo !== undefined) {
      const p0 = propagateSatellite(iss, t0);
      const p1 = propagateSatellite(iss, t0 + 10 * 60_000);
      expect(p0.altitudeKm).toBeGreaterThan(350);
      expect(p0.altitudeKm).toBeLessThan(500);
      expect(p0.speedKmS).toBeGreaterThan(7.4);
      expect(p0.speedKmS).toBeLessThan(7.9);
      expect(Math.abs(p0.latDeg)).toBeLessThanOrEqual(iss.inclinationDeg + 1);
      // ISS moves substantially in 10 minutes (~4,500 km).
      expect(Math.hypot(p1.localX - p0.localX, p1.localY - p0.localY, p1.localZ - p0.localZ)).toBeGreaterThan(0.2);

      const g0 = propagateSatellite(geo, t0);
      expect(g0.altitudeKm).toBeGreaterThan(35_000);
      expect(g0.shellRadius).toBeGreaterThan(p0.shellRadius);
      expect(satelliteShellRadius(420)).toBeGreaterThanOrEqual(SATELLITE_MIN_RADIUS);
      expect(satelliteShellRadius(36_000)).toBeLessThanOrEqual(SATELLITE_MAX_RADIUS);

      const ring = sampleSatelliteOrbitPoints(iss, t0, 48);
      expect(ring.length).toBe(49);
    }

    const store = new SatelliteBufferStore();
    store.ingestSnapshot(snap, t0);
    expect(store.count).toBe(DEMO_SATELLITE_COUNT);
    expect(store.getLiveById("DEMO-25544")).not.toBeNull();
  });

  it("normalizes CelesTrak OMM JSON and caches /api/satellites responses cleanly", async () => {
    const sampleOmm = JSON.stringify([
      {
        OBJECT_NAME: "ISS (ZARYA)",
        NORAD_CAT_ID: 25_544,
        EPOCH: "2026-12-28T00:00:00.000000",
        MEAN_MOTION: 15.5,
        ECCENTRICITY: 0.0007,
        INCLINATION: 51.64,
        RA_OF_ASC_NODE: 120.5,
        ARG_OF_PERICENTER: 45.0,
        MEAN_ANOMALY: 10.0,
      },
    ]);
    const parsed = normalizeCelesTrakOmmJson(sampleOmm, "station", 10);
    expect(parsed?.length).toBe(1);
    expect(parsed?.[0]?.noradId).toBe("25544");

    let calls = 0;
    const clockMs = Date.UTC(2026, 11, 28, 12, 0, 0);
    const gateway = createSatellitesGateway({
      now: () => clockMs,
      fetchImpl: (input) => {
        calls += 1;
        const url = getRequestUrl(input);
        if (url.includes("GROUP=stations")) {
          return Promise.resolve(new Response(sampleOmm, { status: 200 }));
        }
        return Promise.resolve(new Response("[]", { status: 200 }));
      },
    });

    const r1 = await gateway(new Request("https://earth.gxspace.tech/api/satellites"));
    expect(r1.status).toBe(200);
    expect(r1.headers.get("x-satellites-cache")).toBe("MISS");
    const decoded = decodeSatellitesPayload(await r1.text());
    expect(decoded?.satellites.length).toBe(1);

    const callsAfterFirst = calls;
    const r2 = await gateway(new Request("https://earth.gxspace.tech/api/satellites"));
    expect(r2.headers.get("x-satellites-cache")).toBe("HIT");
    expect(calls).toBe(callsAfterFirst);
  });
});
