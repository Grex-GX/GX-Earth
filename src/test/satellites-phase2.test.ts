import { describe, expect, it } from "vitest";

import {
  computeSatelliteInstanceScale,
  SATELLITE_SELECTED_MIN_DIST,
} from "@/components/earth/holo/LiveSatellitesLayer";
import { CAMERA_NEAR, safeMinZoomDistance } from "@/lib/earth-config";
import {
  DEMO_SATELLITE_COUNT,
  generateDemoSatellitesSnapshot,
} from "@/lib/satellites/demo-satellites";
import { computeRearEarthBlend, isOccludedByEarthSphere } from "@/lib/geo/coordinates";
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
  deduplicateColocatedSatellites,
  isDockedOrDebrisSatellite,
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

function makeGroupOmm(prefix: number, count: number, meanMotion: number): string {
  return JSON.stringify(
    Array.from({ length: count }, (_, i) => ({
      OBJECT_NAME: `SAT-${String(prefix)}-${String(i)}`,
      NORAD_CAT_ID: prefix * 1000 + i,
      EPOCH: "2026-12-28T00:00:00.000000",
      MEAN_MOTION: meanMotion,
      ECCENTRICITY: 0.0005,
      INCLINATION: meanMotion < 2 ? 0.1 : 53.0,
      RA_OF_ASC_NODE: (i * 360) / Math.max(1, count),
      ARG_OF_PERICENTER: 0,
      MEAN_ANOMALY: (i * 47) % 360,
    })),
  );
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

  it("eliminates docked station modules, rocket bodies, and 3D co-located twins while preserving true orbits and constant angular scale", () => {
    expect(isDockedOrDebrisSatellite("ISS (ZARYA)", "25544")).toBe(false);
    expect(isDockedOrDebrisSatellite("CSS (TIANHE)", "48274")).toBe(false);
    expect(isDockedOrDebrisSatellite("ISS (NAUKA)", "49044")).toBe(true);
    expect(isDockedOrDebrisSatellite("PROGRESS-MS 34", "60001")).toBe(true);
    expect(isDockedOrDebrisSatellite("CREW DRAGON 13", "60002")).toBe(true);
    expect(isDockedOrDebrisSatellite("SHENZHOU-24", "60003")).toBe(true);
    expect(isDockedOrDebrisSatellite("FALCON 9 R/B", "60004")).toBe(true);

    const stationsOmm = JSON.stringify([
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
      {
        OBJECT_NAME: "ISS (NAUKA)",
        NORAD_CAT_ID: 49_044,
        EPOCH: "2026-12-28T00:00:00.000000",
        MEAN_MOTION: 15.5,
        ECCENTRICITY: 0.0007,
        INCLINATION: 51.64,
        RA_OF_ASC_NODE: 120.5,
        ARG_OF_PERICENTER: 45.0,
        MEAN_ANOMALY: 10.0,
      },
      {
        OBJECT_NAME: "PROGRESS-MS 35",
        NORAD_CAT_ID: 61_111,
        EPOCH: "2026-12-28T00:00:00.000000",
        MEAN_MOTION: 15.5,
        ECCENTRICITY: 0.0007,
        INCLINATION: 51.64,
        RA_OF_ASC_NODE: 120.5,
        ARG_OF_PERICENTER: 45.0,
        MEAN_ANOMALY: 10.0,
      },
    ]);
    const normalizedStations = normalizeCelesTrakOmmJson(stationsOmm, "station", 30);
    expect(normalizedStations?.length).toBe(1);
    expect(normalizedStations?.[0]?.noradId).toBe("25544");

    const nowMs = Date.UTC(2026, 11, 28, 12, 0, 0);
    const geoOmm = JSON.stringify([
      {
        OBJECT_NAME: "MEASAT-3A",
        NORAD_CAT_ID: 35_491,
        EPOCH: "2026-12-28T00:00:00.000000",
        MEAN_MOTION: 1.0027,
        ECCENTRICITY: 0.0002,
        INCLINATION: 0.04,
        RA_OF_ASC_NODE: 91.5,
        ARG_OF_PERICENTER: 0.0,
        MEAN_ANOMALY: 10.0,
      },
      {
        OBJECT_NAME: "MEASAT-3B",
        NORAD_CAT_ID: 40_147,
        EPOCH: "2026-12-28T00:00:00.000000",
        MEAN_MOTION: 1.0027,
        ECCENTRICITY: 0.0002,
        INCLINATION: 0.04,
        RA_OF_ASC_NODE: 91.55,
        ARG_OF_PERICENTER: 0.0,
        MEAN_ANOMALY: 10.0,
      },
      {
        OBJECT_NAME: "HIMAWARI-9",
        NORAD_CAT_ID: 41_836,
        EPOCH: "2026-12-28T00:00:00.000000",
        MEAN_MOTION: 1.0027,
        ECCENTRICITY: 0.0002,
        INCLINATION: 0.04,
        RA_OF_ASC_NODE: 140.7,
        ARG_OF_PERICENTER: 0.0,
        MEAN_ANOMALY: 10.0,
      },
    ]);
    const geoCandidates = normalizeCelesTrakOmmJson(geoOmm, "comms", 10) ?? [];
    expect(geoCandidates.length).toBe(3);
    const deduped = deduplicateColocatedSatellites(geoCandidates, nowMs);
    expect(deduped.satellites.length).toBe(2);
    expect(deduped.colocatedFilteredCount).toBe(1);
    const firstBefore = geoCandidates[0];
    const firstAfter = deduped.satellites[0];
    expect(firstBefore).toBeDefined();
    expect(firstAfter).toBeDefined();
    if (firstBefore !== undefined && firstAfter !== undefined) {
      const beforeProp = propagateSatellite(firstBefore, nowMs);
      const afterProp = propagateSatellite(firstAfter, nowMs);
      expect(afterProp.localX).toBe(beforeProp.localX);
      expect(afterProp.localY).toBe(beforeProp.localY);
      expect(afterProp.localZ).toBe(beforeProp.localZ);
    }

    // Sub-linear perspective scaling restores natural GEO > MEO > LEO depth parallax
    // and strong Focus growth while capping foreground GEO and fading smoothly at the near plane.
    const pxPerRad900 = 900 / (2 * Math.tan((22.5 * Math.PI) / 180));
    const geoGlobal = computeSatelliteInstanceScale(1.355, false, 1.0);
    const meoGlobal = computeSatelliteInstanceScale(1.405, false, 1.0);
    const leoGlobal = computeSatelliteInstanceScale(1.61, false, 1.0);
    const geoPx = ((1.88 * geoGlobal) / 1.355) * pxPerRad900;
    const meoPx = ((1.88 * meoGlobal) / 1.405) * pxPerRad900;
    const leoPx = ((1.88 * leoGlobal) / 1.61) * pxPerRad900;
    expect(geoPx).toBeGreaterThan(meoPx);
    expect(meoPx).toBeGreaterThan(leoPx);
    expect(geoPx).toBeGreaterThanOrEqual(19);
    expect(geoPx).toBeLessThanOrEqual(26);
    expect(leoPx).toBeGreaterThanOrEqual(19);
    expect(leoPx).toBeLessThanOrEqual(26);

    const focusGeoScale = computeSatelliteInstanceScale(0.725, false, 1.0);
    const focusGeoPx = ((1.88 * focusGeoScale) / 0.725) * pxPerRad900;
    const focusGeoSelPx = ((1.88 * computeSatelliteInstanceScale(0.725, true, 1.0)) / 0.725) * pxPerRad900;
    expect(focusGeoPx).toBeGreaterThanOrEqual(30);
    expect(focusGeoPx).toBeLessThanOrEqual(38);
    expect(focusGeoSelPx).toBeGreaterThanOrEqual(44);
    expect(focusGeoSelPx).toBeLessThanOrEqual(56);

    const fgGeoScale = computeSatelliteInstanceScale(0.16, false, 1.0);
    const fgGeoPx = ((1.88 * fgGeoScale) / 0.16) * pxPerRad900;
    expect(fgGeoPx).toBeLessThanOrEqual(55);
    expect(computeSatelliteInstanceScale(0.05, false, 1.0)).toBe(0);
    expect(computeSatelliteInstanceScale(0.1, false, 1.0)).toBe(0);
    const fadeLow = computeSatelliteInstanceScale(0.115, false, 1.0);
    const fadeMid = computeSatelliteInstanceScale(0.13, false, 1.0);
    const fadeHigh = computeSatelliteInstanceScale(0.145, false, 1.0);
    expect(fadeLow).toBeGreaterThan(0);
    expect(fadeMid).toBeGreaterThan(fadeLow);
    expect(fadeHigh).toBeGreaterThan(fadeMid);
    expect(fgGeoScale).toBeGreaterThan(fadeHigh);

    expect(computeSatelliteInstanceScale(1.4, false, 0.5)).toBeCloseTo(
      computeSatelliteInstanceScale(1.4, false, 1.0) * 0.5,
      6,
    );
    expect(computeSatelliteInstanceScale(1.4, false, 1.5)).toBeCloseTo(
      computeSatelliteInstanceScale(1.4, false, 1.0) * 1.5,
      6,
    );
    expect(computeSatelliteInstanceScale(1.4, false, 2.0)).toBeCloseTo(
      computeSatelliteInstanceScale(1.4, false, 1.0) * 2.0,
      6,
    );
    // Selected satellite at extreme close zoom + 200% stays capped against clipping/oversizing.
    expect(computeSatelliteInstanceScale(0.18, true, 2.0)).toBeLessThanOrEqual(
      0.18 * 0.052 + 1e-6,
    );
  });

  it("never assigns zero scale to selected satellites across near, min, and safe max zoom", () => {
    const pxPerRad900 = 900 / (2 * Math.tan((22.5 * Math.PI) / 180));
    const nearDistances = [0, 0.02, 0.04, 0.05, 0.1, 0.12, 0.15, 0.22];
    const multipliers = [0.5, 1.0, 2.0];

    for (const mult of multipliers) {
      for (const d of nearDistances) {
        const s = computeSatelliteInstanceScale(d, true, mult);
        expect(Number.isFinite(s)).toBe(true);
        expect(s).toBeGreaterThan(0);
      }
      expect(computeSatelliteInstanceScale(Number.NaN, true, mult)).toBeGreaterThan(0);
    }

    // Selected close-range size stays bounded (no perspective explosion) and fits past CAMERA_NEAR.
    for (const d of [0.05, 0.1, 0.22]) {
      const s = computeSatelliteInstanceScale(d, true, 1.0);
      const px = ((1.88 * s) / d) * pxPerRad900;
      const halfWidthWorld = 0.94 * s;
      expect(px).toBeLessThanOrEqual(85);
      expect(halfWidthWorld).toBeLessThan(d - CAMERA_NEAR);
    }

    // Compare min-zoom and safe max-zoom clearance for LEO, MEO, and GEO shells.
    const shells = [
      { label: "LEO", radius: satelliteShellRadius(420) },
      { label: "MEO", radius: satelliteShellRadius(20_200) },
      { label: "GEO", radius: satelliteShellRadius(35_786) },
    ];
    for (const shell of shells) {
      const minZoomDist = 5.6 - shell.radius;
      const safeMaxZoom = safeMinZoomDistance(shell.radius);
      const safeMaxDist = safeMaxZoom - shell.radius;
      expect(safeMaxDist).toBeGreaterThanOrEqual(0.22 - 1e-6);
      expect(safeMaxDist).toBeGreaterThan(CAMERA_NEAR);
      expect(computeSatelliteInstanceScale(minZoomDist, true, 1.0)).toBeGreaterThan(0);
      expect(computeSatelliteInstanceScale(safeMaxDist, true, 1.0)).toBeGreaterThan(0);
    }

    // Unselected satellites still clip cleanly at <= 0.10 and fade in smoothly across [0.10 .. 0.16].
    expect(computeSatelliteInstanceScale(0.05, false, 1.0)).toBe(0);
    expect(computeSatelliteInstanceScale(0.1, false, 1.0)).toBe(0);
    expect(computeSatelliteInstanceScale(0.13, false, 1.0)).toBeGreaterThan(0);
    expect(SATELLITE_SELECTED_MIN_DIST).toBeGreaterThan(CAMERA_NEAR);
  });

  it("separates LEO/MEO/GEO shells monotonically, occludes behind Earth, batches CelesTrak <=4 sockets with glo-ops, and scales to 1,500 satellites", async () => {
    const rLeo = satelliteShellRadius(420);
    const rBoundaryLeoMeo = satelliteShellRadius(2000);
    const rMeo = satelliteShellRadius(20_200);
    const rBoundaryMeoGeo = satelliteShellRadius(32_000);
    const rGeo = satelliteShellRadius(35_786);
    const rHeo = satelliteShellRadius(42_000);

    expect(rLeo).toBeGreaterThan(SATELLITE_MIN_RADIUS);
    expect(rLeo).toBeLessThan(1.18);
    expect(rBoundaryLeoMeo).toBeCloseTo(1.18, 5);
    expect(rMeo).toBeGreaterThanOrEqual(1.34);
    expect(rMeo).toBeLessThanOrEqual(1.44);
    expect(rBoundaryMeoGeo).toBeCloseTo(1.46, 5);
    expect(rGeo).toBeGreaterThanOrEqual(1.52);
    expect(rGeo).toBeLessThanOrEqual(1.64);
    expect(rHeo).toBeGreaterThan(rGeo);
    expect(rHeo).toBeLessThanOrEqual(SATELLITE_MAX_RADIUS);
    expect(rMeo - rLeo).toBeGreaterThanOrEqual(0.25);
    expect(rGeo - rMeo).toBeGreaterThanOrEqual(0.14);

    // Analytical occlusion on LEO/GEO rings: front & limb visible, far-side occluded.
    const cam: readonly [number, number, number] = [0, 0, 4.2];
    expect(isOccludedByEarthSphere(cam, [0, 0, rGeo])).toBe(false);
    expect(isOccludedByEarthSphere(cam, [rGeo, 0, -0.4])).toBe(false);
    expect(isOccludedByEarthSphere(cam, [0, 0, -rGeo])).toBe(true);
    expect(isOccludedByEarthSphere(cam, [0, 0, -rLeo])).toBe(true);

    // Rear holographic blend activates only behind Earth's silhouette across LEO/MEO/GEO & zoom levels.
    expect(computeRearEarthBlend(cam, [0, 0, rGeo])).toBe(0);
    expect(computeRearEarthBlend(cam, [rGeo, 0, -0.4])).toBe(0);
    expect(computeRearEarthBlend(cam, [0, 0, -rGeo])).toBe(1);
    expect(computeRearEarthBlend(cam, [0, 0, -rMeo])).toBe(1);
    expect(computeRearEarthBlend(cam, [0, 0, -rLeo])).toBe(1);
    expect(computeRearEarthBlend([0, 0, 1.797], [0, 0, -rGeo])).toBe(1);
    expect(computeRearEarthBlend([0, 0, 5.6], [0, 0, -rGeo])).toBe(1);

    // Gateway uses glo-ops (not broken glonass-ops), includes beidou & iridium-NEXT, and stays <=4 sockets/batch.
    const requestedUrls: Array<string> = [];
    let active = 0;
    let peak = 0;
    const nowMs = Date.UTC(2026, 11, 28, 12, 0, 0);

    const gateway = createSatellitesGateway({
      now: () => nowMs,
      fetchImpl: (input) => {
        const url = getRequestUrl(input);
        requestedUrls.push(url);
        active += 1;
        peak = Math.max(peak, active);
        return Promise.resolve().then(() => {
          active -= 1;
          if (url.includes("GROUP=geo")) {
            return new Response(makeGroupOmm(90, 220, 1.0027), { status: 200 });
          }
          if (url.includes("GROUP=oneweb")) {
            return new Response(makeGroupOmm(70, 200, 13.1), { status: 200 });
          }
          if (url.includes("GROUP=resource")) {
            return new Response(makeGroupOmm(50, 140, 14.5), { status: 200 });
          }
          if (url.includes("GROUP=visual")) {
            return new Response(makeGroupOmm(60, 140, 14.9), { status: 200 });
          }
          if (url.includes("GROUP=glo-ops")) {
            return new Response(makeGroupOmm(40, 29, 2.13), { status: 200 });
          }
          return new Response("[]", { status: 200 });
        });
      },
    });
    const res = await gateway(new Request("https://earth.gxspace.tech/api/satellites"));
    expect(res.status).toBe(200);
    expect(requestedUrls.some((u) => u.includes("GROUP=glo-ops"))).toBe(true);
    expect(requestedUrls.some((u) => u.includes("GROUP=glonass-ops"))).toBe(false);
    expect(requestedUrls.some((u) => u.includes("GROUP=beidou"))).toBe(true);
    expect(requestedUrls.some((u) => u.includes("GROUP=iridium-NEXT"))).toBe(true);
    expect(peak).toBeLessThanOrEqual(4);

    const decoded = decodeSatellitesPayload(await res.text());
    expect(decoded).not.toBeNull();
    expect(decoded?.satellites.length ?? 0).toBeGreaterThan(500);
    expect(decoded?.satellites.length ?? 0).toBeLessThanOrEqual(960);

    // SatelliteBufferStore supports 1,500 satellites and detects co-located pairs via O(N) spatial hash.
    const store = new SatelliteBufferStore();
    expect(store.maxCapacity).toBe(1536);
    const twinA = {
      noradId: "TWIN-1",
      name: "TWIN-1",
      satClass: "comms" as const,
      epochMs: nowMs,
      meanMotionRevPerDay: 1.0027,
      eccentricity: 0.0002,
      inclinationDeg: 0.05,
      raanDeg: 10,
      argPerigeeDeg: 0,
      meanAnomalyDeg: 45,
      periodMin: 1436,
      orbitRegime: "GEO" as const,
    };
    const twinB = { ...twinA, noradId: "TWIN-2", name: "TWIN-2" };
    store.ingestSnapshot(
      {
        provider: "demo",
        freshness: "demo",
        observedAtMs: nowMs,
        totalTracked: 2,
        staleReason: null,
        satellites: [twinA, twinB],
      },
      nowMs,
    );
    expect(store.duplicatePosCount).toBe(1);
    expect(store.overlapPairCount).toBe(1);
  });
});
