import { DEG_TO_RAD, RAD_TO_DEG } from "@/lib/geo/coordinates";
import type { AircraftCategory, AircraftTelemetry, FlightsSnapshot } from "./types";

export const DEMO_AIRCRAFT_COUNT = 180;
export const MAX_DEMO_AIRCRAFT = 1000;

type AirportNode = {
  code: string;
  country: string;
  lat: number;
  lng: number;
};

// 30 major airports distributed across all 6 inhabited continents for balanced global DEMO coverage.
const DEMO_AIRPORTS: ReadonlyArray<AirportNode> = [
  { code: "MAD", country: "Spain", lat: 40.472, lng: -3.561 },
  { code: "LHR", country: "United Kingdom", lat: 51.47, lng: -0.454 },
  { code: "CDG", country: "France", lat: 49.009, lng: 2.548 },
  { code: "FRA", country: "Germany", lat: 50.038, lng: 8.562 },
  { code: "IST", country: "Turkey", lat: 41.275, lng: 28.752 },
  { code: "JFK", country: "United States", lat: 40.641, lng: -73.778 },
  { code: "LAX", country: "United States", lat: 33.942, lng: -118.408 },
  { code: "MIA", country: "United States", lat: 25.796, lng: -80.287 },
  { code: "ORD", country: "United States", lat: 41.974, lng: -87.907 },
  { code: "YYZ", country: "Canada", lat: 43.678, lng: -79.625 },
  { code: "MEX", country: "Mexico", lat: 19.436, lng: -99.072 },
  { code: "GRU", country: "Brazil", lat: -23.436, lng: -46.473 },
  { code: "EZE", country: "Argentina", lat: -34.822, lng: -58.536 },
  { code: "BOG", country: "Colombia", lat: 4.702, lng: -74.147 },
  { code: "SCL", country: "Chile", lat: -33.393, lng: -70.786 },
  { code: "LIM", country: "Peru", lat: -12.022, lng: -77.114 },
  { code: "CMN", country: "Morocco", lat: 33.367, lng: -7.59 },
  { code: "CAI", country: "Egypt", lat: 30.122, lng: 31.406 },
  { code: "LOS", country: "Nigeria", lat: 6.577, lng: 3.321 },
  { code: "NBO", country: "Kenya", lat: -1.319, lng: 36.928 },
  { code: "JNB", country: "South Africa", lat: -26.139, lng: 28.246 },
  { code: "DXB", country: "United Arab Emirates", lat: 25.253, lng: 55.366 },
  { code: "BOM", country: "India", lat: 19.089, lng: 72.868 },
  { code: "DEL", country: "India", lat: 28.556, lng: 77.1 },
  { code: "SIN", country: "Singapore", lat: 1.364, lng: 103.992 },
  { code: "BKK", country: "Thailand", lat: 13.69, lng: 100.75 },
  { code: "PVG", country: "China", lat: 31.144, lng: 121.808 },
  { code: "HND", country: "Japan", lat: 35.549, lng: 139.78 },
  { code: "SYD", country: "Australia", lat: -33.946, lng: 151.177 },
  { code: "AKL", country: "New Zealand", lat: -37.008, lng: 174.785 },
];

// Curated intercontinental + regional corridors so every region & ocean has balanced traffic.
const DEMO_CORRIDORS: ReadonlyArray<readonly [number, number]> = [
  // Trans-Atlantic
  [0, 5], [1, 5], [2, 8], [3, 9], [0, 7], [0, 11], [0, 13], [2, 10], [1, 7], [3, 6],
  // Europe & Mediterranean
  [0, 1], [0, 3], [1, 4], [2, 4], [3, 17], [0, 16], [2, 16], [4, 21],
  // North & Central America
  [5, 6], [5, 7], [6, 8], [8, 9], [7, 10], [6, 10], [9, 6], [5, 10],
  // South America & Americas links
  [7, 13], [7, 11], [10, 13], [10, 15], [13, 15], [15, 14], [14, 12], [11, 12], [11, 14], [5, 11],
  // Africa & Europe/Middle East/South Atlantic
  [16, 18], [18, 20], [17, 19], [19, 20], [16, 17], [18, 19], [20, 21], [11, 20], [2, 18], [1, 20],
  // Middle East & South Asia
  [21, 22], [21, 23], [21, 1], [21, 3], [21, 24], [21, 28], [17, 22], [4, 23],
  // East & Southeast Asia
  [22, 24], [23, 25], [24, 25], [24, 26], [25, 27], [26, 27], [23, 26], [22, 27],
  // Trans-Pacific & Oceania
  [27, 6], [26, 6], [27, 9], [24, 28], [27, 28], [28, 29], [29, 14], [28, 6], [25, 28], [26, 29],
];

const DEMO_PREFIXES: ReadonlyArray<string> = [
  "DMB", "DMF", "DMU", "DML", "DMA", "DMQ", "DME", "DMJ", "DMS", "DMK",
];

type RouteLeg = {
  id: number;
  icao24: string;
  callsign: string;
  originCountry: string;
  category: AircraftCategory;
  squawk: string;
  from: AirportNode;
  to: AirportNode;
  cruiseSpeedMps: number;
  cruiseAltitudeM: number;
  phaseOffset: number;
  distanceRad: number;
};

type SpherePoint = {
  x: number;
  y: number;
  z: number;
};

function toUnitSphere(latDeg: number, lngDeg: number): SpherePoint {
  const lat = latDeg * DEG_TO_RAD;
  const lng = lngDeg * DEG_TO_RAD;
  const cosLat = Math.cos(lat);
  return {
    x: cosLat * Math.cos(lng),
    y: cosLat * Math.sin(lng),
    z: Math.sin(lat),
  };
}

function greatCircleDistanceRad(a: AirportNode, b: AirportNode): number {
  const pa = toUnitSphere(a.lat, a.lng);
  const pb = toUnitSphere(b.lat, b.lng);
  const dot = Math.max(-1, Math.min(1, pa.x * pb.x + pa.y * pb.y + pa.z * pb.z));
  return Math.acos(dot);
}

type GeoPos = {
  lat: number;
  lng: number;
};

function slerpGeo(a: AirportNode, b: AirportNode, fraction: number): GeoPos {
  const pa = toUnitSphere(a.lat, a.lng);
  const pb = toUnitSphere(b.lat, b.lng);
  const dot = Math.max(-1, Math.min(1, pa.x * pb.x + pa.y * pb.y + pa.z * pb.z));
  const omega = Math.acos(dot);
  if (omega < 1e-6) {
    return { lat: a.lat, lng: a.lng };
  }
  const sinOmega = Math.sin(omega);
  const w0 = Math.sin((1 - fraction) * omega) / sinOmega;
  const w1 = Math.sin(fraction * omega) / sinOmega;
  const x = w0 * pa.x + w1 * pb.x;
  const y = w0 * pa.y + w1 * pb.y;
  const z = w0 * pa.z + w1 * pb.z;
  const norm = Math.hypot(x, y, z) || 1;
  return {
    lat: Math.asin(Math.max(-1, Math.min(1, z / norm))) * RAD_TO_DEG,
    lng: Math.atan2(y, x) * RAD_TO_DEG,
  };
}

function initialBearingDeg(from: GeoPos, to: GeoPos): number {
  const lat1 = from.lat * DEG_TO_RAD;
  const lat2 = to.lat * DEG_TO_RAD;
  const dLng = (to.lng - from.lng) * DEG_TO_RAD;
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * RAD_TO_DEG) % 360 + 360) % 360;
}

function buildDemoFleet(count: number): ReadonlyArray<RouteLeg> {
  const fleet: Array<RouteLeg> = [];
  for (let i = 0; i < count; i += 1) {
    const corridor = DEMO_CORRIDORS[i % DEMO_CORRIDORS.length];
    if (corridor === undefined) {
      continue;
    }
    const tier = Math.floor(i / DEMO_CORRIDORS.length);
    const reverse = (tier + i) % 2 === 1;
    const fromNode = DEMO_AIRPORTS[reverse ? corridor[1] : corridor[0]];
    const toNode = DEMO_AIRPORTS[reverse ? corridor[0] : corridor[1]];
    if (fromNode === undefined || toNode === undefined) {
      continue;
    }
    const distanceRad = Math.max(0.05, greatCircleDistanceRad(fromNode, toNode));
    const isLongHaul = distanceRad > 0.65;
    const category: AircraftCategory =
      i % 19 === 0 ? "military" : isLongHaul ? "airliner" : i % 5 === 0 ? "business" : "regional";
    const cruiseSpeedMps =
      category === "military"
        ? 265 + ((i * 7) % 30)
        : isLongHaul
          ? 235 + ((i * 11) % 24)
          : 195 + ((i * 13) % 32);
    const cruiseAltitudeM =
      category === "business"
        ? 12_200 + ((i * 150) % 1200)
        : isLongHaul
          ? 10_400 + ((i * 300) % 1800)
          : 7800 + ((i * 250) % 2400);

    // Golden-ratio spacing along each corridor prevents clumping while covering both directions.
    const phaseOffset = ((i * 0.6180339887 + tier * 0.31) % 1 + 1) % 1;
    const prefix = DEMO_PREFIXES[i % DEMO_PREFIXES.length] ?? "DMB";
    const num = String(100 + ((i * 17) % 899));
    const hexId = `de${i.toString(16).padStart(4, "0")}`;
    const squawkVal = 2000 + ((i * 37) % 5500);
    const squawkOctal = squawkVal.toString(8).slice(-4).padStart(4, "0");

    fleet.push({
      id: i,
      icao24: hexId,
      callsign: `${prefix}${num}`,
      originCountry: fromNode.country,
      category,
      squawk: squawkOctal,
      from: fromNode,
      to: toNode,
      cruiseSpeedMps,
      cruiseAltitudeM,
      phaseOffset,
      distanceRad,
    });
  }
  return fleet;
}

const EARTH_RADIUS_M = 6_371_000;
const DEMO_FLEET = buildDemoFleet(MAX_DEMO_AIRCRAFT);

export function generateDemoFlightsSnapshot(
  nowMs: number,
  requestedCount: number = DEMO_AIRCRAFT_COUNT,
): FlightsSnapshot {
  const activeCount = Math.max(0, Math.min(DEMO_FLEET.length, Math.round(requestedCount)));
  const flights: Array<AircraftTelemetry> = [];

  for (let i = 0; i < activeCount; i += 1) {
    const leg = DEMO_FLEET[i];
    if (leg === undefined) {
      continue;
    }
    const routeLengthM = leg.distanceRad * EARTH_RADIUS_M;
    const legDurationSec = Math.max(900, routeLengthM / leg.cruiseSpeedMps);
    // Ping-pong smoothly along the corridor so flights never teleport across continents.
    const cycles = ((nowMs / 1000) / legDurationSec + leg.phaseOffset) % 2;
    const outbound = cycles < 1;
    const t = outbound ? cycles : 2 - cycles;
    const start = outbound ? leg.from : leg.to;
    const end = outbound ? leg.to : leg.from;

    // Keep within [0.02, 0.98] so flights remain airborne along the route rather than stacked on runways.
    const clampedT = 0.02 + t * 0.96;
    const pos = slerpGeo(start, end, clampedT);
    const ahead = slerpGeo(start, end, Math.min(0.995, clampedT + 0.004));
    const headingDeg = Math.round(initialBearingDeg(pos, ahead) * 10) / 10;

    // Realistic climb / cruise / descent profile along the leg.
    const climbFactor = Math.min(1, clampedT / 0.12);
    const descentFactor = Math.min(1, (1 - clampedT) / 0.12);
    const altScale = Math.min(climbFactor, descentFactor);
    const altitudeM = Math.round(1400 + (leg.cruiseAltitudeM - 1400) * altScale);
    const verticalRateMps =
      clampedT < 0.12 ? 7.5 : clampedT > 0.88 ? -6.5 : 0;

    flights.push({
      icao24: leg.icao24,
      callsign: leg.callsign,
      originCountry: leg.originCountry,
      lat: Math.round(pos.lat * 10_000) / 10_000,
      lng: Math.round(pos.lng * 10_000) / 10_000,
      altitudeM,
      speedMps: leg.cruiseSpeedMps,
      headingDeg,
      verticalRateMps,
      onGround: false,
      category: leg.category,
      squawk: leg.squawk,
      positionTimeMs: nowMs,
    });
  }

  return {
    provider: "demo",
    coverage: "global",
    freshness: "demo",
    observedAtMs: nowMs,
    totalTracked: flights.length,
    staleReason: null,
    flights,
  };
}
