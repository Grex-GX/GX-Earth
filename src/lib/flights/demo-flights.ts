import { DEG_TO_RAD, RAD_TO_DEG } from "@/lib/geo/coordinates";
import type { AircraftCategory, AircraftTelemetry, FlightsSnapshot } from "./types";

export const DEMO_AIRCRAFT_COUNT = 1000;
export const MAX_DEMO_AIRCRAFT = 3000;

type AirportNode = {
  code: string;
  country: string;
  lat: number;
  lng: number;
};

// 48 major airports across all inhabited continents for realistic global DEMO routing.
const DEMO_AIRPORTS: ReadonlyArray<AirportNode> = [
  // Europe (0..11)
  { code: "MAD", country: "Spain", lat: 40.472, lng: -3.561 },
  { code: "LHR", country: "United Kingdom", lat: 51.47, lng: -0.454 },
  { code: "CDG", country: "France", lat: 49.009, lng: 2.548 },
  { code: "FRA", country: "Germany", lat: 50.038, lng: 8.562 },
  { code: "IST", country: "Turkey", lat: 41.275, lng: 28.752 },
  { code: "AMS", country: "Netherlands", lat: 52.31, lng: 4.768 },
  { code: "FCO", country: "Italy", lat: 41.8, lng: 12.239 },
  { code: "ZRH", country: "Switzerland", lat: 47.464, lng: 8.549 },
  { code: "LIS", country: "Portugal", lat: 38.774, lng: -9.134 },
  { code: "ARN", country: "Sweden", lat: 59.652, lng: 17.919 },
  { code: "WAW", country: "Poland", lat: 52.166, lng: 20.967 },
  { code: "ATH", country: "Greece", lat: 37.936, lng: 23.944 },
  // North America (12..21)
  { code: "JFK", country: "United States", lat: 40.641, lng: -73.778 },
  { code: "LAX", country: "United States", lat: 33.942, lng: -118.408 },
  { code: "MIA", country: "United States", lat: 25.796, lng: -80.287 },
  { code: "ORD", country: "United States", lat: 41.974, lng: -87.907 },
  { code: "YYZ", country: "Canada", lat: 43.678, lng: -79.625 },
  { code: "MEX", country: "Mexico", lat: 19.436, lng: -99.072 },
  { code: "DFW", country: "United States", lat: 32.899, lng: -97.04 },
  { code: "SFO", country: "United States", lat: 37.621, lng: -122.379 },
  { code: "ATL", country: "United States", lat: 33.64, lng: -84.427 },
  { code: "YVR", country: "Canada", lat: 49.194, lng: -123.184 },
  // Latin America & Caribbean (22..28)
  { code: "GRU", country: "Brazil", lat: -23.436, lng: -46.473 },
  { code: "EZE", country: "Argentina", lat: -34.822, lng: -58.536 },
  { code: "BOG", country: "Colombia", lat: 4.702, lng: -74.147 },
  { code: "SCL", country: "Chile", lat: -33.393, lng: -70.786 },
  { code: "LIM", country: "Peru", lat: -12.022, lng: -77.114 },
  { code: "PTY", country: "Panama", lat: 9.071, lng: -79.383 },
  { code: "GIG", country: "Brazil", lat: -22.81, lng: -43.251 },
  // Africa (29..34)
  { code: "CMN", country: "Morocco", lat: 33.367, lng: -7.59 },
  { code: "CAI", country: "Egypt", lat: 30.122, lng: 31.406 },
  { code: "LOS", country: "Nigeria", lat: 6.577, lng: 3.321 },
  { code: "NBO", country: "Kenya", lat: -1.319, lng: 36.928 },
  { code: "JNB", country: "South Africa", lat: -26.139, lng: 28.246 },
  { code: "ADD", country: "Ethiopia", lat: 8.978, lng: 38.799 },
  // Middle East & South Asia (35..39)
  { code: "DXB", country: "United Arab Emirates", lat: 25.253, lng: 55.366 },
  { code: "DOH", country: "Qatar", lat: 25.273, lng: 51.608 },
  { code: "BOM", country: "India", lat: 19.089, lng: 72.868 },
  { code: "DEL", country: "India", lat: 28.556, lng: 77.1 },
  { code: "RUH", country: "Saudi Arabia", lat: 24.958, lng: 46.699 },
  // East & Southeast Asia + Oceania (40..47)
  { code: "SIN", country: "Singapore", lat: 1.364, lng: 103.992 },
  { code: "BKK", country: "Thailand", lat: 13.69, lng: 100.75 },
  { code: "PVG", country: "China", lat: 31.144, lng: 121.808 },
  { code: "HND", country: "Japan", lat: 35.549, lng: 139.78 },
  { code: "ICN", country: "South Korea", lat: 37.46, lng: 126.44 },
  { code: "HKG", country: "Hong Kong", lat: 22.309, lng: 113.918 },
  { code: "SYD", country: "Australia", lat: -33.946, lng: 151.177 },
  { code: "AKL", country: "New Zealand", lat: -37.008, lng: 174.785 },
];

// 120+ realistic intercontinental and regional corridors spanning every ocean and continent.
const DEMO_CORRIDORS: ReadonlyArray<readonly [number, number]> = [
  // European corridors
  [0, 1], [0, 2], [0, 3], [0, 6], [0, 8], [1, 2], [1, 3], [1, 5], [1, 9], [1, 4],
  [2, 5], [2, 6], [2, 7], [2, 4], [3, 6], [3, 9], [3, 10], [3, 11], [5, 7], [5, 9],
  [6, 11], [7, 10], [8, 2], [8, 6], [9, 10], [10, 4], [11, 4], [5, 1], [0, 7], [1, 11],
  // Transatlantic tracks
  [0, 12], [0, 14], [1, 12], [1, 13], [1, 15], [1, 16], [1, 14], [1, 20],
  [2, 12], [2, 15], [2, 16], [2, 17], [3, 12], [3, 15], [3, 18], [3, 19],
  [5, 12], [5, 16], [5, 20], [8, 12], [8, 22], [0, 22], [0, 24], [0, 23],
  [2, 22], [2, 28], [1, 22], [6, 23], [3, 23],
  // North & Central America
  [12, 13], [12, 14], [12, 15], [12, 19], [12, 20], [13, 15], [13, 18], [13, 19],
  [13, 21], [14, 17], [14, 18], [14, 20], [15, 16], [15, 18], [15, 19], [15, 21],
  [16, 21], [16, 14], [17, 18], [17, 13], [19, 21], [20, 18], [17, 27], [14, 27],
  // South America
  [22, 23], [22, 25], [22, 26], [22, 28], [22, 24], [23, 25], [23, 26], [24, 26],
  [24, 27], [24, 14], [25, 26], [26, 27], [27, 22], [12, 22], [12, 24], [18, 26],
  // Africa & cross-continental
  [29, 0], [29, 2], [29, 30], [29, 31], [30, 32], [30, 34], [30, 39], [30, 35],
  [31, 33], [31, 34], [31, 1], [31, 2], [32, 33], [32, 34], [32, 35], [33, 35],
  [33, 22], [33, 1], [33, 3], [34, 35], [34, 37], [34, 42],
  // Middle East & South Asia
  [35, 1], [35, 2], [35, 3], [35, 4], [35, 36], [35, 37], [35, 38], [35, 39],
  [35, 40], [35, 41], [35, 42], [35, 43], [35, 46], [36, 1], [36, 12], [36, 40],
  [36, 38], [37, 38], [37, 40], [37, 41], [38, 42], [38, 43], [38, 1], [39, 30],
  // East & Southeast Asia
  [40, 41], [40, 42], [40, 43], [40, 44], [40, 45], [40, 46], [40, 47],
  [41, 42], [41, 43], [41, 45], [42, 43], [42, 44], [42, 45], [43, 44], [43, 45],
  [44, 45], [45, 46], [42, 3], [43, 1], [45, 1], [44, 5],
  // Transpacific & Oceania
  [43, 13], [43, 19], [43, 21], [43, 15], [43, 12], [42, 13], [42, 19], [42, 21],
  [44, 13], [44, 19], [45, 13], [45, 19], [40, 19], [46, 13], [46, 19], [46, 47],
  [46, 43], [46, 42], [47, 13], [47, 25], [47, 40],
];

const DEMO_PREFIXES: ReadonlyArray<string> = [
  "DMB", "DMF", "DMU", "DML", "DMA", "DMQ", "DME", "DMJ", "DMS", "DMK", "DMR", "DMN",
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
  lateralOffsetRad: number;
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

function slerpGeoCurved(
  a: AirportNode,
  b: AirportNode,
  fraction: number,
  lateralOffsetRad: number,
): GeoPos {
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
  let x = w0 * pa.x + w1 * pb.x;
  let y = w0 * pa.y + w1 * pb.y;
  let z = w0 * pa.z + w1 * pb.z;

  // Apply gentle curved airway separation perpendicular to the great-circle plane
  // so parallel flights fan into realistic corridors rather than overlapping straight lines.
  if (Math.abs(lateralOffsetRad) > 1e-5) {
    const nx = pa.y * pb.z - pa.z * pb.y;
    const ny = pa.z * pb.x - pa.x * pb.z;
    const nz = pa.x * pb.y - pa.y * pb.x;
    const nLen = Math.hypot(nx, ny, nz);
    if (nLen > 1e-6) {
      const bend = Math.sin(Math.PI * fraction) * lateralOffsetRad;
      x += (nx / nLen) * bend;
      y += (ny / nLen) * bend;
      z += (nz / nLen) * bend;
    }
  }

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
  return (((Math.atan2(y, x) * RAD_TO_DEG) % 360) + 360) % 360;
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

    // Golden-ratio spacing + subtle lateral track offset (up to ~0.07 rad ≈ 4°) eliminates stacking.
    const phaseOffset = (((i * 0.6180339887 + tier * 0.31) % 1) + 1) % 1;
    const laneSign = tier % 2 === 0 ? 1 : -1;
    const laneMagnitude = ((tier % 6) + 0.5) * 0.011;
    const lateralOffsetRad = Math.min(0.07, laneMagnitude * Math.min(1, distanceRad * 1.6)) * laneSign;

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
      lateralOffsetRad,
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
    const cycles = (nowMs / 1000 / legDurationSec + leg.phaseOffset) % 2;
    const outbound = cycles < 1;
    const t = outbound ? cycles : 2 - cycles;
    const start = outbound ? leg.from : leg.to;
    const end = outbound ? leg.to : leg.from;
    const laneOffset = outbound ? leg.lateralOffsetRad : -leg.lateralOffsetRad;

    const clampedT = 0.02 + t * 0.96;
    const pos = slerpGeoCurved(start, end, clampedT, laneOffset);
    const ahead = slerpGeoCurved(start, end, Math.min(0.995, clampedT + 0.004), laneOffset);
    const headingDeg = Math.round(initialBearingDeg(pos, ahead) * 10) / 10;

    const climbFactor = Math.min(1, clampedT / 0.12);
    const descentFactor = Math.min(1, (1 - clampedT) / 0.12);
    const altScale = Math.min(climbFactor, descentFactor);
    const altitudeM = Math.round(1400 + (leg.cruiseAltitudeM - 1400) * altScale);
    const verticalRateMps = clampedT < 0.12 ? 7.5 : clampedT > 0.88 ? -6.5 : 0;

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
