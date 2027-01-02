import { Matrix4, PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";

import {
  computeAircraftHorizonFactor,
  computeAircraftInstanceScale,
} from "@/components/earth/holo/LiveAircraftLayer";
import {
  DEAD_RECKON_MAX_STALE_SEC,
  formatAltitude,
  formatHeading,
  formatSpeed,
  projectAircraftPosition,
} from "@/lib/flights/dead-reckoning";
import { DEMO_AIRCRAFT_COUNT, generateDemoFlightsSnapshot } from "@/lib/flights/demo-flights";
import { classifyFlightRegion, FlightBufferStore } from "@/lib/flights/flight-store";
import {
  decodeFlightsPayload,
  dedupeAndSampleFlights,
  encodeFlightsPayload,
  normalizeAdsbLolJson,
  normalizeOpenSkyJson,
  sampleFlightsUniformly,
} from "@/lib/flights/normalize";
import {
  createFlightsGateway,
  DEFAULT_REAL_AIRCRAFT_CAP,
  MAX_REAL_AIRCRAFT_CAP,
  parseRetryAfterMs,
} from "@/lib/flights/server-gateway";
import type { AircraftTelemetry } from "@/lib/flights/types";
import {
  AIRCRAFT_MAX_RADIUS,
  AIRCRAFT_MIN_RADIUS,
  aircraftShellRadius,
  computeRearEarthBlend,
  ecefToLocalUnit,
  isOccludedByEarthSphere,
  latLngToLocal,
  latLngToTangentFrame,
  localToLatLng,
} from "@/lib/geo/coordinates";
import { pickFlightFromNdc } from "@/lib/spatial/spatial-picker";

describe("GX EARTH 2.0 coordinate transforms", () => {
  it("round-trips lat/lng through spin-local coordinates and preserves right-handed ENU basis", () => {
    const [x, y, z] = latLngToLocal(40.4168, -3.7038, 1.018);
    const back = localToLatLng(x, y, z);
    expect(back.latDeg).toBeCloseTo(40.4168, 4);
    expect(back.lngDeg).toBeCloseTo(-3.7038, 4);
    expect(back.radius).toBeCloseTo(1.018, 5);

    const frame = latLngToTangentFrame(35.6762, 139.6503, 1.015);
    // east x north must equal up (+1 dot product)
    const cx = frame.east[1] * frame.north[2] - frame.east[2] * frame.north[1];
    const cy = frame.east[2] * frame.north[0] - frame.east[0] * frame.north[2];
    const cz = frame.east[0] * frame.north[1] - frame.east[1] * frame.north[0];
    const dotUp = cx * frame.up[0] + cy * frame.up[1] + cz * frame.up[2];
    expect(dotUp).toBeCloseTo(1, 5);
  });

  it("maps aircraft altitude strictly into [1.014, 1.038] above CityLights (1.008)", () => {
    expect(aircraftShellRadius(null)).toBe(AIRCRAFT_MIN_RADIUS);
    expect(aircraftShellRadius(0)).toBe(AIRCRAFT_MIN_RADIUS);
    expect(aircraftShellRadius(14_000)).toBe(AIRCRAFT_MAX_RADIUS);
    expect(aircraftShellRadius(25_000)).toBe(AIRCRAFT_MAX_RADIUS);
    expect(aircraftShellRadius(7000)).toBeCloseTo(1.026, 5);
  });

  it("permutes standard WGS84 ECEF axes cleanly into GX EARTH spin-local basis", () => {
    // Prime meridian (X=1,Y=0,Z=0) -> +Z in GX EARTH
    expect(ecefToLocalUnit(6371, 0, 0)).toEqual([0, 0, 1]);
    // +90E (X=0,Y=1,Z=0) -> +X in GX EARTH
    expect(ecefToLocalUnit(0, 6371, 0)).toEqual([1, 0, 0]);
    // North Pole (X=0,Y=0,Z=1) -> +Y in GX EARTH
    expect(ecefToLocalUnit(0, 0, 6371)).toEqual([0, 1, 0]);
  });
});

describe("Flight normalization, dead-reckoning, and wire round-trip", () => {
  it("normalizes OpenSky and adsb.lol payloads and round-trips compact wire tuples", () => {
    const nowMs = 1_760_000_000_000;
    const openSkyJson = JSON.stringify({
      time: 1_760_000_000,
      states: [
        [
          "34510a",
          "IBE3162 ",
          "Spain",
          1_759_999_995,
          1_759_999_998,
          -3.7038,
          40.4168,
          10_600,
          false,
          230.5,
          84.2,
          2.5,
          null,
          10_950,
          "1200",
          false,
          0,
          4,
        ],
        ["bad-id", "BAD", "Nowhere", 0, 0, 999, 999, 0, false, 0, 0, 0, null, null, null, false, 0, 0],
      ],
    });
    const parsed = normalizeOpenSkyJson(openSkyJson, nowMs);
    expect(parsed).not.toBeNull();
    expect(parsed?.flights.length).toBe(1);
    const first = parsed?.flights[0];
    expect(first?.icao24).toBe("34510a");
    expect(first?.callsign).toBe("IBE3162");
    expect(first?.altitudeM).toBe(10_950);
    expect(first?.category).toBe("airliner");

    const encoded = encodeFlightsPayload({
      provider: "opensky",
      coverage: "global",
      freshness: "live",
      observedAtMs: nowMs,
      totalTracked: 1,
      staleReason: null,
      flights: parsed?.flights ?? [],
    });
    const decoded = decodeFlightsPayload(JSON.stringify(encoded));
    expect(decoded?.flights.length).toBe(1);
    expect(decoded?.flights[0]?.callsign).toBe("IBE3162");

    const adsbJson = JSON.stringify({
      now: 1_760_000_000,
      ac: [
        {
          hex: "ae1234",
          flight: "RCH101  ",
          lat: 51.5,
          lon: -0.12,
          alt_baro: 32_000,
          gs: 450,
          track: 270,
          baro_rate: 500,
          squawk: "4321",
          category: "A5",
          seen_pos: 2,
        },
      ],
    });
    const adsbParsed = normalizeAdsbLolJson(adsbJson, nowMs, { isMilitaryFeed: true });
    expect(adsbParsed?.flights.length).toBe(1);
    expect(adsbParsed?.flights[0]?.category).toBe("military");
    expect(adsbParsed?.flights[0]?.altitudeM).toBeGreaterThan(9000);
  });

  it("dead-reckons airborne flights and freezes extrapolation past 90s stale", () => {
    const moved60 = projectAircraftPosition({
      latDeg: 0,
      lngDeg: 0,
      speedMps: 250,
      headingDeg: 90,
      elapsedSec: 60,
      onGround: false,
    });
    expect(moved60.lngDeg).toBeGreaterThan(0.1);
    expect(Math.abs(moved60.latDeg)).toBeLessThan(0.01);

    const moved90 = projectAircraftPosition({
      latDeg: 0,
      lngDeg: 0,
      speedMps: 250,
      headingDeg: 90,
      elapsedSec: DEAD_RECKON_MAX_STALE_SEC,
      onGround: false,
    });
    const moved600 = projectAircraftPosition({
      latDeg: 0,
      lngDeg: 0,
      speedMps: 250,
      headingDeg: 90,
      elapsedSec: 600,
      onGround: false,
    });
    expect(moved600.lngDeg).toBeCloseTo(moved90.lngDeg, 6);

    const parked = projectAircraftPosition({
      latDeg: 40,
      lngDeg: -3,
      speedMps: 200,
      headingDeg: 90,
      elapsedSec: 30,
      onGround: true,
    });
    expect(parked).toEqual({ latDeg: 40, lngDeg: -3 });

    expect(formatAltitude(10_000, false)).toContain("ft");
    expect(formatAltitude(0, true)).toBe("GND");
    expect(formatSpeed(250)).toContain("kt");
    expect(formatHeading(5)).toBe("005°");
  });
});

describe("Analytical O(1) spatial picker with horizon occlusion", () => {
  it("picks a front-hemisphere flight and rejects an occluded back-hemisphere flight", () => {
    const store = new FlightBufferStore(16);
    const nowMs = Date.now();
    store.ingestSnapshot({
      provider: "opensky",
      coverage: "global",
      freshness: "live",
      observedAtMs: nowMs,
      totalTracked: 2,
      staleReason: null,
      flights: [
        {
          icao24: "aaaaaa",
          callsign: "FRONT1",
          originCountry: "Spain",
          lat: 0,
          lng: 0,
          altitudeM: 10_000,
          speedMps: 0,
          headingDeg: 0,
          verticalRateMps: 0,
          onGround: false,
          category: "airliner",
          squawk: "",
          positionTimeMs: nowMs,
        },
        {
          icao24: "bbbbbb",
          callsign: "BACK01",
          originCountry: "Fiji",
          lat: 0,
          lng: 180,
          altitudeM: 10_000,
          speedMps: 0,
          headingDeg: 0,
          verticalRateMps: 0,
          onGround: false,
          category: "airliner",
          squawk: "",
          positionTimeMs: nowMs,
        },
      ],
    });

    const camera = new PerspectiveCamera(45, 16 / 9, 0.1, 500);
    camera.position.set(0, 0, 3);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();

    const identitySpin = new Matrix4();
    const hitFront = pickFlightFromNdc({
      ndcX: 0,
      ndcY: 0,
      camera,
      spinMatrixWorld: identitySpin,
      viewportHeightCss: 900,
      store,
      thresholdPx: 14,
    });
    expect(hitFront?.icao24).toBe("aaaaaa");

    // Flip camera to face only BACK01 (0, 0, -3) -> should pick bbbbbb and NOT aaaaaa
    camera.position.set(0, 0, -3);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    const hitBackSide = pickFlightFromNdc({
      ndcX: 0,
      ndcY: 0,
      camera,
      spinMatrixWorld: identitySpin,
      viewportHeightCss: 900,
      store,
      thresholdPx: 14,
    });
    expect(hitBackSide?.icao24).toBe("bbbbbb");
  });
});

function isStringInput(input: RequestInfo | URL): input is string {
  return typeof input === "string";
}

function extractFetchUrl(input: RequestInfo | URL): string {
  if (isStringInput(input)) {
    return input;
  }
  return "url" in input ? input.url : input.href;
}

describe("Cloudflare Worker /api/flights gateway", () => {
  it("caches fresh OpenSky snapshots, serves STALE on 429, and never sets content-encoding", async () => {
    let clockMs = 1_760_000_000_000;
    let openSkyCalls = 0;
    let shouldRateLimit = false;

    const fakeFetch: typeof fetch = (input) => {
      const url = extractFetchUrl(input);
      if (url.includes("opensky-network.org")) {
        openSkyCalls += 1;
        if (shouldRateLimit) {
          return Promise.resolve(
            new Response("Too Many Requests", {
              status: 429,
              headers: { "retry-after": "60" },
            }),
          );
        }
        return Promise.resolve(
          Response.json({
            time: Math.floor(clockMs / 1000),
            states: [
              ["34510a", "IBE100", "Spain", Math.floor(clockMs / 1000), Math.floor(clockMs / 1000), -3.7, 40.4, 10_000, false, 220, 90, 0, null, 10_200, "1200", false, 0, 4],
            ],
          }),
        );
      }
      return Promise.resolve(new Response("Not Found", { status: 404 }));
    };

    const gateway = createFlightsGateway({
      fetchImpl: fakeFetch,
      now: () => clockMs,
      credentials: () => ({}),
    });

    const res1 = await gateway(new Request("https://earth.gxspace.tech/api/flights?lat=40&lng=-4"));
    expect(res1.status).toBe(200);
    expect(res1.headers.get("x-flights-cache")).toBe("MISS");
    expect(res1.headers.get("content-encoding")).toBeNull();
    expect(openSkyCalls).toBe(1);

    // Within 15s TTL -> cache HIT without hitting upstream
    clockMs += 5000;
    const res2 = await gateway(new Request("https://earth.gxspace.tech/api/flights?lat=40&lng=-4"));
    expect(res2.status).toBe(200);
    expect(res2.headers.get("x-flights-cache")).toBe("HIT");
    expect(openSkyCalls).toBe(1);

    // After TTL expires and OpenSky returns 429 -> serves warm STALE snapshot
    clockMs += 20_000;
    shouldRateLimit = true;
    const res3 = await gateway(new Request("https://earth.gxspace.tech/api/flights?lat=40&lng=-4"));
    expect(res3.status).toBe(200);
    expect(res3.headers.get("x-flights-cache")).toBe("STALE");
    expect(res3.headers.get("x-data-stale")).toBe("true");
    const decoded = decodeFlightsPayload(await res3.text());
    expect(decoded?.freshness).toBe("stale");
    expect(decoded?.flights.length).toBe(1);
  });

  it("falls back to adsb.lol regional feed when cold OpenSky returns 429", async () => {
    const clockMs = 1_760_000_000_000;
    const fakeFetch: typeof fetch = (input) => {
      const url = extractFetchUrl(input);
      if (url.includes("opensky-network.org")) {
        return Promise.resolve(
          new Response("Rate limited", { status: 429, headers: { "retry-after": "120" } }),
        );
      }
      if (url.includes("api.adsb.lol/v2/point/")) {
        return Promise.resolve(
          Response.json({
            now: Math.floor(clockMs / 1000),
            ac: [
              {
                hex: "4ca123",
                flight: "RYR42A",
                lat: 48.2,
                lon: 8.1,
                alt_baro: 34_000,
                gs: 440,
                track: 135,
              },
            ],
          }),
        );
      }
      return Promise.resolve(new Response("Not Found", { status: 404 }));
    };

    const gateway = createFlightsGateway({
      fetchImpl: fakeFetch,
      now: () => clockMs,
      credentials: () => ({}),
    });

    const res = await gateway(new Request("https://earth.gxspace.tech/api/flights?lat=48&lng=8"));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-flights-provider")).toBe("adsb-lol");
    expect(res.headers.get("x-flights-cache")).toBe("FALLBACK");
    const decoded = decodeFlightsPayload(await res.text());
    expect(decoded?.provider).toBe("adsb-lol");
    expect(decoded?.coverage).toBe("regional");
    expect(decoded?.flights[0]?.callsign).toBe("RYR42A");

    expect(parseRetryAfterMs("90", clockMs)).toBe(90_000);
    expect(parseRetryAfterMs("5", clockMs)).toBe(30_000);
  });

  it("rejects non-GET methods with 405", async () => {
    const gateway = createFlightsGateway({
      fetchImpl: () => Promise.resolve(new Response("ok")),
      now: () => 1_760_000_000_000,
    });
    const res = await gateway(new Request("https://earth.gxspace.tech/api/flights", { method: "POST" }));
    expect(res.status).toBe(405);
  });

  it("merges multi-hub adsb.lol fallback into global coverage and deduplicates by icao24", async () => {
    const clockMs = 1_760_000_000_000;
    const fakeFetch: typeof fetch = (input) => {
      const url = extractFetchUrl(input);
      if (url.includes("opensky-network.org")) {
        return Promise.resolve(new Response("Rate limited", { status: 429 }));
      }
      if (url.includes("/v2/point/51.5/-0.1/")) {
        return Promise.resolve(
          Response.json({
            now: Math.floor(clockMs / 1000),
            ac: [{ hex: "390001", flight: "AFR101", lat: 48.8, lon: 2.3, alt_baro: 35_000, gs: 450, track: 90 }],
          }),
        );
      }
      if (url.includes("/v2/point/35.7/139.7/")) {
        return Promise.resolve(
          Response.json({
            now: Math.floor(clockMs / 1000),
            ac: [
              { hex: "840001", flight: "JAL202", lat: 35.7, lon: 139.7, alt_baro: 36_000, gs: 460, track: 270 },
              { hex: "390001", flight: "AFR101", lat: 48.8, lon: 2.3, alt_baro: 35_000, gs: 450, track: 90 },
            ],
          }),
        );
      }
      return Promise.resolve(new Response("Not Found", { status: 404 }));
    };

    const gateway = createFlightsGateway({
      fetchImpl: fakeFetch,
      now: () => clockMs,
      credentials: () => ({}),
    });

    const res = await gateway(new Request("https://earth.gxspace.tech/api/flights?lat=40&lng=-4"));
    expect(res.status).toBe(200);
    const decoded = decodeFlightsPayload(await res.text());
    expect(decoded?.provider).toBe("adsb-lol");
    expect(decoded?.coverage).toBe("global");
    expect(decoded?.flights.length).toBe(2);
  });

  it("supports progressive ?stage=fast (Wave 1) followed by ?stage=full (Wave 2 merge) with <=5 sockets/wave", async () => {
    const clockMs = 1_760_000_000_000;
    let activeSockets = 0;
    let peakSockets = 0;
    const fakeFetch: typeof fetch = (input) => {
      activeSockets += 1;
      peakSockets = Math.max(peakSockets, activeSockets);
      try {
        const url = extractFetchUrl(input);
        if (url.includes("opensky-network.org")) {
          return Promise.resolve(new Response("busy", { status: 429 }));
        }
        if (url.includes("/v2/point/51.5/-0.1/")) {
          return Promise.resolve(
            Response.json({
              now: Math.floor(clockMs / 1000),
              ac: [{ hex: "400001", flight: "BAW1", lat: 51.5, lon: -0.1, alt_baro: 34_000, gs: 460, track: 90 }],
            }),
          );
        }
        if (url.includes("/v2/point/-23.5/-46.6/")) {
          return Promise.resolve(
            Response.json({
              now: Math.floor(clockMs / 1000),
              ac: [{ hex: "e40002", flight: "TAM2", lat: -23.5, lon: -46.6, alt_baro: 36_000, gs: 470, track: 180 }],
            }),
          );
        }
        return Promise.resolve(new Response("not found", { status: 404 }));
      } finally {
        activeSockets -= 1;
      }
    };

    const gateway = createFlightsGateway({
      fetchImpl: fakeFetch,
      now: () => clockMs,
      credentials: () => ({}),
    });

    const fastRes = await gateway(new Request("https://earth.gxspace.tech/api/flights?stage=fast&lat=48&lng=8"));
    expect(fastRes.status).toBe(200);
    expect(fastRes.headers.get("x-flights-stage")).toBe("fast");
    const fastDecoded = decodeFlightsPayload(await fastRes.text());
    expect(fastDecoded?.flights.length).toBe(1);

    const fullRes = await gateway(new Request("https://earth.gxspace.tech/api/flights?stage=full&lat=48&lng=8"));
    expect(fullRes.status).toBe(200);
    expect(fullRes.headers.get("x-flights-stage")).toBe("full");
    const fullDecoded = decodeFlightsPayload(await fullRes.text());
    expect(fullDecoded?.flights.length).toBe(2);
    expect(peakSockets).toBeLessThanOrEqual(5);
  });
});

describe("Phase A global stratification and DEMO aircraft simulation", () => {
  it("stratifies global sampling so sparse continents survive heavy US/EU clustering", () => {
    const flights: Array<AircraftTelemetry> = [];
    for (let i = 0; i < 80; i += 1) {
      flights.push({
        icao24: `a0${i.toString(16).padStart(4, "0")}`,
        callsign: `USA${String(i)}`,
        originCountry: "United States",
        lat: 33 + (i % 10) * 0.45,
        lng: -82 + Math.floor(i / 10) * 0.55,
        altitudeM: 10_000,
        speedMps: 230,
        headingDeg: 90,
        verticalRateMps: 0,
        onGround: false,
        category: "airliner",
        squawk: "1200",
        positionTimeMs: 1_760_000_000_000,
      });
    }
    flights.push(
      {
        icao24: "e40001",
        callsign: "GLO100",
        originCountry: "Brazil",
        lat: -23.5,
        lng: -46.6,
        altitudeM: 10_500,
        speedMps: 235,
        headingDeg: 180,
        verticalRateMps: 0,
        onGround: false,
        category: "airliner",
        squawk: "2100",
        positionTimeMs: 1_760_000_000_000,
      },
      {
        icao24: "7c0001",
        callsign: "QFA001",
        originCountry: "Australia",
        lat: -33.9,
        lng: 151.2,
        altitudeM: 11_000,
        speedMps: 245,
        headingDeg: 310,
        verticalRateMps: 0,
        onGround: false,
        category: "airliner",
        squawk: "3100",
        positionTimeMs: 1_760_000_000_000,
      },
    );

    const sampled = sampleFlightsUniformly(flights, 10);
    expect(sampled.length).toBe(10);
    expect(sampled.some((f) => f.icao24 === "e40001")).toBe(true);
    expect(sampled.some((f) => f.icao24 === "7c0001")).toBe(true);
  });

  it("never re-stacks terminal overflow or airport gate transponders and scales markers by camera distance", async () => {
    const stacked: Array<AircraftTelemetry> = [];
    for (let i = 0; i < 60; i += 1) {
      stacked.push({
        icao24: `ab${i.toString(16).padStart(4, "0")}`,
        callsign: `JFK${String(i)}`,
        originCountry: "United States",
        lat: 40.6413 + (i % 5) * 0.015,
        lng: -73.7781 + Math.floor(i / 5) * 0.012,
        altitudeM: i < 20 ? 0 : 1200 + i * 50,
        speedMps: i < 20 ? 0 : 140,
        headingDeg: 45,
        verticalRateMps: 0,
        onGround: i < 20,
        category: i < 20 ? "ground" : "airliner",
        squawk: "1200",
        positionTimeMs: 1_760_000_000_000,
      });
    }
    // Even with maxCount=1000 >> 60, de-overlapping keeps only non-colliding micro-cells (<= 2)
    // instead of dumping all 60 terminal & grounded aircraft onto JFK.
    const result = dedupeAndSampleFlights(stacked, 1000);
    expect(result.flights.length).toBeLessThanOrEqual(2);
    expect(result.flights.every((f) => !f.onGround)).toBe(true);

    // Sub-linear perspective scaling recovers natural 3D growth when zooming in
    // while keeping min, global, medium, and max zoom bounded and crisp.
    const pxPerRad900 = 900 / (2 * Math.tan((22.5 * Math.PI) / 180));
    const minZoomScale = computeAircraftInstanceScale(4.58, false, 1.0);
    const globalScale = computeAircraftInstanceScale(1.66, false, 1.0);
    const mediumScale = computeAircraftInstanceScale(0.83, false, 1.0);
    const maxZoomScale = computeAircraftInstanceScale(0.36, false, 1.0);
    const minZoomPx = ((1.63 * minZoomScale) / 4.58) * pxPerRad900;
    const globalPx = ((1.63 * globalScale) / 1.66) * pxPerRad900;
    const mediumPx = ((1.63 * mediumScale) / 0.83) * pxPerRad900;
    const maxZoomPx = ((1.63 * maxZoomScale) / 0.36) * pxPerRad900;
    expect(minZoomPx).toBeLessThan(globalPx);
    expect(globalPx).toBeLessThan(mediumPx);
    expect(mediumPx).toBeLessThan(maxZoomPx);
    expect(globalPx).toBeGreaterThanOrEqual(12);
    expect(globalPx).toBeLessThanOrEqual(16);
    expect(maxZoomPx).toBeGreaterThanOrEqual(28);
    expect(maxZoomPx).toBeLessThanOrEqual(38);

    const selectedMaxScale = computeAircraftInstanceScale(0.36, true, 1.0);
    const selectedMaxPx = ((1.63 * selectedMaxScale) / 0.36) * pxPerRad900;
    expect(selectedMaxScale).toBeCloseTo(maxZoomScale * 1.45, 6);
    expect(selectedMaxPx).toBeLessThan(55);

    // Selected aircraft at extreme close zoom + 200% stays capped against clipping/oversizing.
    const selectedClose200 = computeAircraftInstanceScale(0.18, true, 2.0);
    expect(selectedClose200).toBeLessThanOrEqual(0.18 * 0.048 + 1e-6);

    const halfScale = computeAircraftInstanceScale(1.66, false, 0.5);
    const midUpScale = computeAircraftInstanceScale(1.66, false, 1.5);
    const doubleScale = computeAircraftInstanceScale(1.66, false, 2.0);
    expect(halfScale).toBeCloseTo(globalScale * 0.5, 6);
    expect(midUpScale).toBeCloseTo(globalScale * 1.5, 6);
    expect(doubleScale).toBeCloseTo(globalScale * 2.0, 6);
    expect(computeAircraftInstanceScale(1.66, false, 99)).toBeCloseTo(doubleScale, 6);
    expect(computeAircraftInstanceScale(1.66, false, 0.01)).toBeCloseTo(halfScale, 6);

    expect(classifyFlightRegion(40.7, -74.0)).toBe("na");
    expect(classifyFlightRegion(50.0, 8.6)).toBe("eu");
    expect(classifyFlightRegion(35.7, 139.7)).toBe("asia");
    expect(classifyFlightRegion(52.0, -30.0)).toBe("ocean");

    // Automatic adsb.fi failover when BOTH OpenSky and adsb.lol return 429
    const nowMs = 1_760_000_000_000;
    const rescueGateway = createFlightsGateway({
      now: () => nowMs,
      credentials: () => ({}),
      fetchImpl: (input) => {
        const url = extractFetchUrl(input);
        if (url.includes("opensky-network.org") || url.includes("api.adsb.lol")) {
          return Promise.resolve(new Response("rate limited", { status: 429 }));
        }
        if (url.includes("opendata.adsb.fi")) {
          return Promise.resolve(
            Response.json({
              now: Math.floor(nowMs / 1000),
              aircraft: [
                { hex: "484001", flight: "KLM101", lat: 52.3, lon: 4.7, alt_baro: 36_000, gs: 460, track: 95 },
              ],
            }),
          );
        }
        return Promise.resolve(new Response("not found", { status: 404 }));
      },
    });
    const rescueRes = await rescueGateway(
      new Request("https://earth.gxspace.tech/api/flights?stage=fast"),
    );
    expect(rescueRes.status).toBe(200);
    const rescueSnap = decodeFlightsPayload(await rescueRes.text());
    expect(rescueSnap?.flights.length).toBe(1);
    expect(rescueSnap?.flights[0]?.callsign).toBe("KLM101");
  });

  it("generates >= 100 globally distributed, moving DEMO aircraft without external APIs", () => {
    const t0 = 1_760_000_000_000;
    const snap0 = generateDemoFlightsSnapshot(t0);
    const snap1 = generateDemoFlightsSnapshot(t0 + 60_000);

    expect(snap0.provider).toBe("demo");
    expect(snap0.freshness).toBe("demo");
    expect(snap0.flights.length).toBe(DEMO_AIRCRAFT_COUNT);
    expect(snap0.flights.length).toBeGreaterThanOrEqual(100);

    expect(snap0.flights.some((f) => f.lat > 30 && f.lng < -50)).toBe(true);
    expect(snap0.flights.some((f) => f.lat < -15 && f.lng < -30)).toBe(true);
    expect(snap0.flights.some((f) => f.lat > 30 && f.lng > 0 && f.lng < 40)).toBe(true);
    expect(snap0.flights.some((f) => f.lat < -10 && f.lng > 10 && f.lng < 50)).toBe(true);
    expect(snap0.flights.some((f) => f.lat > 10 && f.lng > 90)).toBe(true);
    expect(snap0.flights.some((f) => f.lat < -20 && f.lng > 130)).toBe(true);

    const f0 = snap0.flights[0];
    const f1 = snap1.flights[0];
    expect(f0).toBeDefined();
    expect(f1).toBeDefined();
    if (f0 !== undefined && f1 !== undefined) {
      expect(Math.hypot(f1.lat - f0.lat, f1.lng - f0.lng)).toBeGreaterThan(0.05);
    }

    const store = new FlightBufferStore();
    store.ingestSnapshot(snap0);
    expect(store.count).toBe(DEMO_AIRCRAFT_COUNT);
    expect(store.visibleCount).toBe(DEMO_AIRCRAFT_COUNT);
  });

  it("keeps selected aircraft visible across min/max zoom and near the planetary horizon", () => {
    const pxPerRad900 = 900 / (2 * Math.tan((22.5 * Math.PI) / 180));
    const distances = [4.58, 1.66, 0.83, 0.6, 0.36, 0.12, 0];
    for (const d of distances) {
      const s = computeAircraftInstanceScale(d, true, 1.0);
      expect(Number.isFinite(s)).toBe(true);
      expect(s).toBeGreaterThan(0);
    }
    expect(computeAircraftInstanceScale(Number.NaN, true, 1.0)).toBeGreaterThan(0);

    const minPx = ((1.63 * computeAircraftInstanceScale(4.58, true, 1.0)) / 4.58) * pxPerRad900;
    const focusPx = ((1.63 * computeAircraftInstanceScale(0.6, true, 1.0)) / 0.6) * pxPerRad900;
    const maxPx = ((1.63 * computeAircraftInstanceScale(0.36, true, 1.0)) / 0.36) * pxPerRad900;
    expect(minPx).toBeGreaterThan(8);
    expect(focusPx).toBeGreaterThan(minPx);
    expect(maxPx).toBeGreaterThan(focusPx);
    expect(maxPx).toBeLessThan(55);

    // Horizon visibility: selected aircraft stay prominent at limb and never vanish on far side.
    expect(computeAircraftHorizonFactor(0.0, true)).toBeGreaterThanOrEqual(0.9);
    expect(computeAircraftHorizonFactor(-0.1, true)).toBeGreaterThanOrEqual(0.6);
    expect(computeAircraftHorizonFactor(-0.5, true)).toBeCloseTo(0.35, 6);
    expect(computeAircraftHorizonFactor(0.5, true)).toBeCloseTo(1.0, 6);

    // Unselected aircraft keep their v0.9.10 back-hemisphere attenuation.
    expect(computeAircraftHorizonFactor(-0.5, false)).toBeCloseTo(0.05, 6);
    expect(computeAircraftHorizonFactor(0.5, false)).toBeCloseTo(1.0, 6);
  });

  it("supports analytical Earth occlusion, true_heading fallback, scalable limits up to 3,000, and time-rotated adsb.fi failover", async () => {
    const cam: readonly [number, number, number] = [0, 0, 3.0];
    // Front hemisphere aircraft is visible; far hemisphere aircraft behind Earth is occluded; limb target outside disk is visible.
    expect(isOccludedByEarthSphere(cam, [0, 0, 1.02])).toBe(false);
    expect(isOccludedByEarthSphere(cam, [0, 0, -1.02])).toBe(true);
    expect(isOccludedByEarthSphere(cam, [1.3, 0, -0.5])).toBe(false);

    // Hybrid rear-of-Earth blend factor matches the GLSL rear pass smoothly across angles and zooms.
    expect(computeRearEarthBlend(cam, [0, 0, 1.026])).toBe(0);
    expect(computeRearEarthBlend(cam, [1.3, 0, -0.5])).toBe(0);
    expect(computeRearEarthBlend(cam, [0, 0, -1.026])).toBe(1);
    expect(computeRearEarthBlend([0, 0, 5.6], [0, 0, -1.026])).toBe(1);
    expect(computeRearEarthBlend([0, 0, 1.38], [0, 0, -1.026])).toBe(1);
    const grazing = computeRearEarthBlend([0, 0, 5.0], [1.01, 0, 0]);
    expect(grazing).toBeGreaterThan(0);
    expect(grazing).toBeLessThan(1);

    // ADS-B true_heading fallback when track is absent.
    const nowMs = 1_760_000_000_000;
    const adsbHeading = normalizeAdsbLolJson(
      JSON.stringify({
        now: Math.floor(nowMs / 1000),
        ac: [
          {
            hex: "a0b1c2",
            flight: "THG123",
            lat: 41.2,
            lon: 2.1,
            alt_baro: 32_000,
            gs: 430,
            true_heading: 215,
          },
        ],
      }),
      nowMs,
    );
    expect(adsbHeading?.flights[0]?.headingDeg).toBe(215);

    // Verify dynamic ?limit= supports >1,000 up to MAX_REAL_AIRCRAFT_CAP (3,000) with default 1,500.
    expect(DEFAULT_REAL_AIRCRAFT_CAP).toBe(1500);
    expect(MAX_REAL_AIRCRAFT_CAP).toBe(3000);
    const largeStates: Array<Array<string | number | boolean | null>> = [];
    for (let i = 0; i < 3200; i += 1) {
      const lat = -50 + ((i * 73) % 100);
      const lng = -175 + ((i * 137) % 350);
      const icao = (1_048_576 + i).toString(16);
      largeStates.push([
        icao,
        `FLT${String(i)}`,
        "Global",
        Math.floor(nowMs / 1000),
        Math.floor(nowMs / 1000),
        lng + (i % 13) * 0.03,
        lat + (i % 11) * 0.03,
        10_000 + (i % 2000),
        false,
        235,
        (i * 17) % 360,
        0,
        null,
        10_200 + (i % 2000),
        "1200",
        false,
        0,
        4,
      ]);
    }
    const openSkyPayload = JSON.stringify({ time: Math.floor(nowMs / 1000), states: largeStates });
    const limitGateway = createFlightsGateway({
      now: () => nowMs,
      credentials: () => ({}),
      fetchImpl: (input) => {
        const url = extractFetchUrl(input);
        if (url.includes("opensky-network.org")) {
          return Promise.resolve(new Response(openSkyPayload, { status: 200 }));
        }
        return Promise.resolve(new Response("not found", { status: 404 }));
      },
    });
    const res2500 = await limitGateway(
      new Request("https://earth.gxspace.tech/api/flights?limit=2500"),
    );
    expect(res2500.status).toBe(200);
    const decoded2500 = decodeFlightsPayload(await res2500.text());
    expect(decoded2500?.flights.length).toBeGreaterThan(1500);
    expect(decoded2500?.flights.length).toBeLessThanOrEqual(2500);

    // Cold-isolate adsb.fi failover starts from a time-bucketed hub rather than always index 0.
    const fiUrls: Array<string> = [];
    const coldIsoGateway = createFlightsGateway({
      now: () => nowMs + 7 * 25_000,
      credentials: () => ({}),
      fetchImpl: (input) => {
        const url = extractFetchUrl(input);
        if (url.includes("opensky-network.org") || url.includes("api.adsb.lol")) {
          return Promise.resolve(new Response("rate limited", { status: 429 }));
        }
        if (url.includes("opendata.adsb.fi")) {
          fiUrls.push(url);
          return Promise.resolve(
            Response.json({
              now: Math.floor((nowMs + 7 * 25_000) / 1000),
              aircraft: [
                {
                  hex: "7c9001",
                  flight: "QFA901",
                  lat: -33.9,
                  lon: 151.2,
                  alt_baro: 35_000,
                  gs: 465,
                  track: 180,
                },
              ],
            }),
          );
        }
        return Promise.resolve(new Response("not found", { status: 404 }));
      },
    });
    const fiRes = await coldIsoGateway(
      new Request("https://earth.gxspace.tech/api/flights?stage=fast"),
    );
    expect(fiRes.status).toBe(200);
    expect(fiUrls.length).toBeGreaterThanOrEqual(1);
    expect(fiUrls[0]).not.toContain("/lat/40.7/lon/-74/");
    expect(fiUrls[0]).not.toContain("/lat/50.5/lon/4/");
  });
});
