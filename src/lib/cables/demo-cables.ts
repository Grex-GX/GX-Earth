import { CURATED_SUBMARINE_CABLES } from "./curated-cables";
import type { CableLandingStation, CableWaypoint, SubmarineCableRecord } from "./types";

export const DEMO_CABLE_COUNT = 30;
export const MAX_DEMO_CABLES = 100;

type OceanCorridor = {
  corridor: string;
  segments: ReadonlyArray<ReadonlyArray<CableWaypoint>>;
  landingPoints: ReadonlyArray<string>;
};

// Ocean-routed synthetic corridor templates so expanded DEMO cables stay strictly over water.
const DEMO_OCEAN_CORRIDORS: ReadonlyArray<OceanCorridor> = [
  {
    corridor: "North Atlantic",
    landingPoints: ["Halifax, CA", "Galway, IE"],
    segments: [[[44.6, -63.5], [48.5, -42.0], [52.0, -22.0], [53.2, -9.1]]],
  },
  {
    corridor: "North Atlantic",
    landingPoints: ["New York, US", "Lisbon, PT"],
    segments: [[[40.6, -73.8], [39.0, -52.0], [38.5, -30.0], [38.7, -9.2]]],
  },
  {
    corridor: "South Atlantic",
    landingPoints: ["Fortaleza, BR", "Lagos, NG"],
    segments: [[[-3.7, -38.5], [-1.0, -20.0], [3.0, -6.0], [6.4, 3.4]]],
  },
  {
    corridor: "South Atlantic",
    landingPoints: ["Rio de Janeiro, BR", "Cape Town, ZA"],
    segments: [[[-22.9, -43.2], [-27.5, -24.0], [-31.0, -4.0], [-33.9, 18.4]]],
  },
  {
    corridor: "Mediterranean",
    landingPoints: ["Valencia, ES", "Athens, GR"],
    segments: [[[39.4, -0.3], [38.0, 6.0], [36.5, 14.5], [37.9, 23.7]]],
  },
  {
    corridor: "Indian Ocean",
    landingPoints: ["Mombasa, KE", "Mumbai, IN"],
    segments: [[[-4.0, 39.7], [2.0, 52.0], [11.5, 64.0], [19.1, 72.8]]],
  },
  {
    corridor: "Indian Ocean",
    landingPoints: ["Colombo, LK", "Perth, AU"],
    segments: [[[6.9, 79.8], [-5.0, 88.0], [-19.0, 102.0], [-31.9, 115.8]]],
  },
  {
    corridor: "North Pacific",
    landingPoints: ["Seattle, US", "Tokyo, JP"],
    segments: [[[47.6, -122.4], [50.0, -152.0], [45.0, -179.0], [40.0, 158.0], [35.6, 139.8]]],
  },
  {
    corridor: "Central Pacific",
    landingPoints: ["Los Angeles, US", "Honolulu, US", "Manila, PH"],
    segments: [[[33.9, -118.4], [21.3, -158.0], [16.5, 165.0], [14.6, 121.0]]],
  },
  {
    corridor: "South Pacific",
    landingPoints: ["Auckland, NZ", "Valparaíso, CL"],
    segments: [[[-36.8, 174.8], [-40.0, -152.0], [-38.0, -114.0], [-33.0, -71.6]]],
  },
  {
    corridor: "Caribbean & Americas",
    landingPoints: ["Miami, US", "Cartagena, CO"],
    segments: [[[25.8, -80.2], [20.5, -78.0], [15.5, -76.0], [10.4, -75.5]]],
  },
  {
    corridor: "East Asia",
    landingPoints: ["Shanghai, CN", "Singapore, SG"],
    segments: [[[31.2, 121.5], [22.0, 117.0], [12.0, 111.0], [1.3, 103.8]]],
  },
];

function deriveStations(
  names: ReadonlyArray<string>,
  segments: ReadonlyArray<ReadonlyArray<CableWaypoint>>,
): ReadonlyArray<CableLandingStation> {
  const firstLine = segments[0];
  if (firstLine === undefined || firstLine.length === 0) {
    return [];
  }
  const out: Array<CableLandingStation> = [];
  for (let i = 0; i < names.length; i += 1) {
    const name = names[i];
    if (name === undefined) {
      continue;
    }
    const idx = Math.round((i / Math.max(1, names.length - 1)) * (firstLine.length - 1));
    const wp = firstLine[idx] ?? firstLine[0];
    if (wp !== undefined) {
      out.push({ name, lat: wp[0], lng: wp[1] });
    }
  }
  return out;
}

function buildDemoCablePool(total: number): ReadonlyArray<SubmarineCableRecord> {
  const pool: Array<SubmarineCableRecord> = [];

  for (let i = 0; i < CURATED_SUBMARINE_CABLES.length && pool.length < total; i += 1) {
    const base = CURATED_SUBMARINE_CABLES[i];
    if (base === undefined) {
      continue;
    }
    pool.push({
      id: `demo-${base.id}`,
      name: `DEMO · ${base.name}`,
      corridor: base.corridor,
      operator: `${base.operator} (DEMO)`,
      capacityTbps: base.capacityTbps,
      rfsYear: base.rfsYear,
      lengthKm: base.lengthKm,
      landingPoints: base.landingPoints,
      landingStations: base.landingStations,
      segments: base.segments,
      sourceKind: "demo",
    });
  }

  for (let i = pool.length; i < total; i += 1) {
    const tmpl = DEMO_OCEAN_CORRIDORS[i % DEMO_OCEAN_CORRIDORS.length];
    if (tmpl === undefined) {
      continue;
    }
    const tier = Math.floor(i / DEMO_OCEAN_CORRIDORS.length);
    const sign = tier % 2 === 0 ? 1 : -1;
    const offsetDeg = ((tier % 5) + 1) * 0.65 * sign;
    const shiftedSegments: Array<Array<CableWaypoint>> = tmpl.segments.map((line) =>
      line.map(([lat, lng], idx) => {
        const taper = idx === 0 || idx === line.length - 1 ? 0 : 1;
        return [
          Math.max(-72, Math.min(72, lat + offsetDeg * taper)),
          ((lng + offsetDeg * 0.6 * taper + 540) % 360) - 180,
        ];
      }),
    );
    const seq = i + 1;
    pool.push({
      id: `demo-cable-${String(seq).padStart(3, "0")}`,
      name: `DEMO · SUBSEA LINK ${String(seq).padStart(3, "0")}`,
      corridor: tmpl.corridor,
      operator: "Simulated Subsea Consortium",
      capacityTbps: 48 + ((i * 19) % 240),
      rfsYear: 2016 + (i % 11),
      lengthKm: 2800 + ((i * 613) % 14_000),
      landingPoints: tmpl.landingPoints,
      landingStations: deriveStations(tmpl.landingPoints, shiftedSegments),
      segments: shiftedSegments,
      sourceKind: "demo",
    });
  }

  return pool;
}

const DEMO_CABLE_POOL = buildDemoCablePool(MAX_DEMO_CABLES);

export function generateDemoSubmarineCables(
  requestedCount: number = DEMO_CABLE_COUNT,
): ReadonlyArray<SubmarineCableRecord> {
  const count = Math.max(0, Math.min(DEMO_CABLE_POOL.length, Math.round(requestedCount)));
  return DEMO_CABLE_POOL.slice(0, count);
}
