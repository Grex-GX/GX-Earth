import { z } from "zod";

import {
  categoryToIndex,
  flightsApiPayloadSchema,
  indexToCategory,
} from "./types";
import type {
  AircraftCategory,
  AircraftTelemetry,
  FlightCoverage,
  FlightsApiPayload,
  FlightsDiagnosticsMeta,
  FlightsSnapshot,
  FlightWireTuple,
} from "./types";

export const MAX_WIRE_FLIGHTS = 5000;

const FEET_TO_METERS = 0.3048;
const KNOTS_TO_MPS = 0.514444;
const FPM_TO_MPS = 0.00508;
const ICAO24_PATTERN = /^[0-9a-f~]{6,8}$/u;
const CALLSIGN_CLEAN = /[^A-Z0-9-]/gu;
const SQUAWK_PATTERN = /^[0-7]{4}$/u;

const openSkyResponseSchema = z.object({
  time: z.number().finite().optional(),
  states: z.array(z.array(z.union([z.string(), z.number(), z.boolean(), z.null()]))).nullable().optional(),
});

const adsbLolAircraftSchema = z.object({
  hex: z.string().nullable().optional(),
  flight: z.string().nullable().optional(),
  lat: z.number().finite().nullable().optional(),
  lon: z.number().finite().nullable().optional(),
  alt_baro: z.union([z.number().finite(), z.string()]).nullable().optional(),
  alt_geom: z.union([z.number().finite(), z.string()]).nullable().optional(),
  gs: z.number().finite().nullable().optional(),
  track: z.number().finite().nullable().optional(),
  true_heading: z.number().finite().nullable().optional(),
  baro_rate: z.number().finite().nullable().optional(),
  geom_rate: z.number().finite().nullable().optional(),
  squawk: z
    .union([z.string(), z.number().finite()])
    .transform(String)
    .nullable()
    .optional(),
  category: z.string().nullable().optional(),
  seen_pos: z.number().finite().nullable().optional(),
  seen: z.number().finite().nullable().optional(),
  dbFlags: z.number().finite().nullable().optional(),
});

const adsbLolResponseSchema = z.object({
  now: z.number().finite().optional(),
  ac: z.array(z.unknown()).optional(),
  aircraft: z.array(z.unknown()).optional(),
});

function cleanCallsign(raw: string): string {
  return raw.trim().toUpperCase().replaceAll(CALLSIGN_CLEAN, "").slice(0, 12);
}

function cleanSquawk(raw: string): string {
  const trimmed = raw.trim();
  return SQUAWK_PATTERN.test(trimmed) ? trimmed : "";
}

function normalizeHeading(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) {
    return null;
  }
  const wrapped = ((value % 360) + 360) % 360;
  return Math.round(wrapped * 10) / 10;
}

function round1(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) {
    return null;
  }
  return Math.round(value * 10) / 10;
}

function round4(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function classifyOpenSkyCategory(code: number | null, onGround: boolean): AircraftCategory {
  if (onGround) {
    return "ground";
  }
  if (code === 8) {
    return "helicopter";
  }
  if (code === 6 || code === 5 || code === 4) {
    return "airliner";
  }
  if (code === 3) {
    return "regional";
  }
  if (code === 2) {
    return "light";
  }
  if (code === 7) {
    return "military";
  }
  if (code === 16 || code === 17) {
    return "ground";
  }
  return "other";
}

function classifyAdsbEmitter(emitter: string, onGround: boolean, isMilitary: boolean): AircraftCategory {
  if (onGround) {
    return "ground";
  }
  if (isMilitary) {
    return "military";
  }
  const code = emitter.trim().toUpperCase();
  if (code === "A7") {
    return "helicopter";
  }
  if (code === "A5" || code === "A4" || code === "A3") {
    return "airliner";
  }
  if (code === "A2") {
    return "business";
  }
  if (code === "A1") {
    return "light";
  }
  if (code === "C1" || code === "C2") {
    return "ground";
  }
  return "other";
}

function isValidLatLng(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

// Three-stage anti-clustering and density-preserving global sampler:
// 1. Deduplicate identical ICAO24 transponders and exact ~1 km (0.01 deg) duplicate coordinates.
// 2. De-overlap inside latitude-corrected 0.22 deg (~24 km) spherical micro-cells (max 1 aircraft/cell,
//    never re-stacking overflow aircraft or airport gate transponders onto occupied terminal cells).
// 3. Distribute macro quotas across 10 deg x 10 deg cells via sqrt(count) weighting so dense EU/US
//    corridors stay naturally dense while sparse regions (SA, AF, OC, ATL, PAC) remain visible.
const MICRO_CELL_DEG = 0.22;
const MICRO_CELL_DEG_DENSE = 0.15;
const DUP_COORD_SCALE = 100;
const MACRO_CELL_DEG = 10;
const MACRO_LAT_BINS = Math.round(180 / MACRO_CELL_DEG);
const MACRO_LNG_BINS = Math.round(360 / MACRO_CELL_DEG);

function pickAltitudeScore(item: AircraftTelemetry): number {
  const alt = item.altitudeM ?? 0;
  const movingBonus = item.speedMps !== null && item.speedMps > 20 ? 50_000 : 0;
  return movingBonus + alt;
}

function sphericalMicroCellKey(lat: number, lng: number, cellDeg: number = MICRO_CELL_DEG): number {
  const latBins = Math.ceil(180 / cellDeg) + 1;
  const maxLngBins = Math.ceil(360 / cellDeg) + 1;
  const latBin = Math.max(0, Math.min(latBins - 1, Math.floor((lat + 90) / cellDeg)));
  const cosLat = Math.max(0.22, Math.cos((lat * Math.PI) / 180));
  const lngStep = cellDeg / cosLat;
  const normLng = (((lng + 180) % 360) + 360) % 360;
  const lngBin = Math.max(0, Math.min(maxLngBins - 1, Math.floor(normLng / lngStep)));
  return latBin * maxLngBins + lngBin;
}

function exactCoordKey(lat: number, lng: number): number {
  const latGrid = Math.round((lat + 90) * DUP_COORD_SCALE);
  const lngGrid = Math.round(((((lng + 180) % 360) + 360) % 360) * DUP_COORD_SCALE);
  return latGrid * 40_000 + lngGrid;
}

type MicroCellSelection = {
  selected: Array<AircraftTelemetry>;
  occupiedCells: Set<number>;
};

export type SampledFlightsResult = {
  flights: Array<AircraftTelemetry>;
  diagnostics: FlightsDiagnosticsMeta;
};

export type NormalizedFlightsBatch = {
  observedAtMs: number;
  totalTracked: number;
  flights: Array<AircraftTelemetry>;
  diagnostics: FlightsDiagnosticsMeta;
};

function selectBestPerMicroCell(
  list: ReadonlyArray<AircraftTelemetry>,
  cellDeg: number,
  excludedCells?: ReadonlySet<number>,
): MicroCellSelection {
  const bestByCell = new Map<number, AircraftTelemetry>();
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    if (item === undefined) {
      continue;
    }
    const key = sphericalMicroCellKey(item.lat, item.lng, cellDeg);
    if (excludedCells !== undefined && excludedCells.has(key)) {
      continue;
    }
    const current = bestByCell.get(key);
    if (current === undefined || pickAltitudeScore(item) > pickAltitudeScore(current)) {
      bestByCell.set(key, item);
    }
  }
  return {
    selected: Array.from(bestByCell.values()),
    occupiedCells: new Set(bestByCell.keys()),
  };
}

function selectWithSqrtMacroQuotas(
  list: ReadonlyArray<AircraftTelemetry>,
  maxCount: number,
): Array<AircraftTelemetry> {
  if (list.length <= maxCount) {
    return [...list];
  }
  const buckets = new Map<number, Array<AircraftTelemetry>>();
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    if (item === undefined) {
      continue;
    }
    const latBin = Math.max(0, Math.min(MACRO_LAT_BINS - 1, Math.floor((item.lat + 90) / MACRO_CELL_DEG)));
    const normLng = (((item.lng + 180) % 360) + 360) % 360;
    const lngBin = Math.max(0, Math.min(MACRO_LNG_BINS - 1, Math.floor(normLng / MACRO_CELL_DEG)));
    const key = latBin * MACRO_LNG_BINS + lngBin;
    let bucket = buckets.get(key);
    if (bucket === undefined) {
      bucket = [];
      buckets.set(key, bucket);
    }
    bucket.push(item);
  }

  const cells = Array.from(buckets.values());
  let totalWeight = 0;
  const weights: Array<number> = [];
  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i];
    const w = cell === undefined ? 0 : Math.sqrt(cell.length);
    weights.push(w);
    totalWeight += w;
  }

  const quotas: Array<number> = [];
  let assigned = 0;
  const allowOnePerCell = cells.length <= maxCount;
  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i];
    const w = weights[i] ?? 0;
    if (cell === undefined || totalWeight <= 0) {
      quotas.push(0);
      continue;
    }
    const raw = Math.floor((w / totalWeight) * maxCount);
    const base = allowOnePerCell ? Math.max(1, raw) : raw;
    const q = Math.min(cell.length, base);
    quotas.push(q);
    assigned += q;
  }

  // Distribute leftover budget round-robin across cells with remaining capacity.
  let remaining = maxCount - assigned;
  let guard = 0;
  while (remaining > 0 && guard < 12) {
    let progressed = false;
    for (let i = 0; i < cells.length && remaining > 0; i += 1) {
      const cell = cells[i];
      const q = quotas[i] ?? 0;
      if (cell !== undefined && q < cell.length) {
        quotas[i] = q + 1;
        remaining -= 1;
        progressed = true;
      }
    }
    if (!progressed) {
      break;
    }
    guard += 1;
  }

  // Trim if floor-of-1 slightly exceeded maxCount.
  let over = assigned - maxCount;
  while (over > 0) {
    let trimmed = false;
    for (let i = 0; i < quotas.length && over > 0; i += 1) {
      const q = quotas[i] ?? 0;
      if (q > 1) {
        quotas[i] = q - 1;
        over -= 1;
        trimmed = true;
      }
    }
    if (!trimmed) {
      break;
    }
  }

  const result: Array<AircraftTelemetry> = [];
  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i];
    const q = quotas[i] ?? 0;
    if (cell === undefined || q <= 0) {
      continue;
    }
    for (let k = 0; k < q; k += 1) {
      const idx = Math.floor((k * cell.length) / q);
      const picked = cell[idx];
      if (picked !== undefined && result.length < maxCount) {
        result.push(picked);
      }
    }
  }
  return result;
}

export function dedupeAndSampleFlights(
  flights: ReadonlyArray<AircraftTelemetry>,
  maxCount: number,
  rawReceivedOverride?: number,
): SampledFlightsResult {
  const receivedCount = rawReceivedOverride ?? flights.length;
  if (maxCount <= 0 || flights.length === 0) {
    return {
      flights: [],
      diagnostics: {
        receivedCount,
        uniqueCount: 0,
        duplicateCoordCount: 0,
        microCellFilteredCount: 0,
      },
    };
  }

  const byIcao = new Map<string, AircraftTelemetry>();
  for (let i = 0; i < flights.length; i += 1) {
    const item = flights[i];
    if (item === undefined) {
      continue;
    }
    const prev = byIcao.get(item.icao24);
    if (prev === undefined || item.positionTimeMs >= prev.positionTimeMs) {
      byIcao.set(item.icao24, item);
    }
  }

  const uniqueCount = byIcao.size;
  const seenCoords = new Map<number, AircraftTelemetry>();
  let duplicateCoordCount = 0;
  for (const item of byIcao.values()) {
    const cKey = exactCoordKey(item.lat, item.lng);
    const existing = seenCoords.get(cKey);
    if (existing === undefined) {
      seenCoords.set(cKey, item);
      continue;
    }
    duplicateCoordCount += 1;
    if (pickAltitudeScore(item) > pickAltitudeScore(existing)) {
      seenCoords.set(cKey, item);
    }
  }

  const airborne: Array<AircraftTelemetry> = [];
  const grounded: Array<AircraftTelemetry> = [];
  for (const item of seenCoords.values()) {
    if (item.onGround) {
      grounded.push(item);
    } else {
      airborne.push(item);
    }
  }

  const cellDeg = maxCount > 1200 ? MICRO_CELL_DEG_DENSE : MICRO_CELL_DEG;
  const airDeoverlapped = selectBestPerMicroCell(airborne, cellDeg);
  let candidates = airDeoverlapped.selected;
  if (candidates.length < maxCount && grounded.length > 0) {
    const groundDeoverlapped = selectBestPerMicroCell(
      grounded,
      cellDeg,
      airDeoverlapped.occupiedCells,
    );
    candidates = [...candidates, ...groundDeoverlapped.selected];
  }

  const microCellFilteredCount = Math.max(0, seenCoords.size - candidates.length);
  const sampled =
    candidates.length <= maxCount ? candidates : selectWithSqrtMacroQuotas(candidates, maxCount);

  return {
    flights: sampled,
    diagnostics: {
      receivedCount,
      uniqueCount,
      duplicateCoordCount,
      microCellFilteredCount,
    },
  };
}

export function sampleFlightsUniformly(
  flights: ReadonlyArray<AircraftTelemetry>,
  maxCount: number,
): Array<AircraftTelemetry> {
  return dedupeAndSampleFlights(flights, maxCount).flights;
}

type OpenSkyCell = string | number | boolean | null | undefined;

function isStringCell(value: OpenSkyCell): value is string {
  return typeof value === "string";
}

function isFiniteNumberCell(value: OpenSkyCell): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function readStringCell(row: ReadonlyArray<string | number | boolean | null>, index: number): string {
  const cell = row[index];
  return isStringCell(cell) ? cell : "";
}

function readNumberCell(
  row: ReadonlyArray<string | number | boolean | null>,
  index: number,
): number | null {
  const cell = row[index];
  return isFiniteNumberCell(cell) ? cell : null;
}

function readBooleanCell(
  row: ReadonlyArray<string | number | boolean | null>,
  index: number,
): boolean {
  return row[index] === true;
}

export function normalizeOpenSkyJson(
  rawJson: string,
  nowMs: number,
  maxFlights: number = MAX_WIRE_FLIGHTS,
): NormalizedFlightsBatch | null {
  let decoded: ReturnType<typeof JSON.parse>;
  try {
    decoded = JSON.parse(rawJson);
  } catch {
    return null;
  }
  const parsed = openSkyResponseSchema.safeParse(decoded);
  if (!parsed.success) {
    return null;
  }
  const snapshotTimeSec = parsed.data.time ?? Math.floor(nowMs / 1000);
  const states = parsed.data.states ?? [];
  const accepted: Array<AircraftTelemetry> = [];

  for (let i = 0; i < states.length; i += 1) {
    const row = states[i];
    if (row === undefined || row.length < 12) {
      continue;
    }
    const icao24 = readStringCell(row, 0).trim().toLowerCase();
    if (!ICAO24_PATTERN.test(icao24)) {
      continue;
    }
    const lng = readNumberCell(row, 5);
    const lat = readNumberCell(row, 6);
    if (lat === null || lng === null || !isValidLatLng(lat, lng)) {
      continue;
    }
    const onGround = readBooleanCell(row, 8);
    const baroAlt = readNumberCell(row, 7);
    const geoAlt = readNumberCell(row, 13);
    const rawAlt = geoAlt ?? baroAlt;
    const altitudeM = rawAlt === null ? null : Math.max(-500, Math.min(35_000, Math.round(rawAlt)));
    const velocity = readNumberCell(row, 9);
    const speedMps = velocity === null ? null : Math.max(0, Math.min(1200, Math.round(velocity * 10) / 10));
    const headingDeg = normalizeHeading(readNumberCell(row, 10));
    const verticalRateMps = round1(readNumberCell(row, 11));
    const categoryCode = readNumberCell(row, 17);
    const posSec = readNumberCell(row, 3) ?? readNumberCell(row, 4) ?? snapshotTimeSec;
    const clampedPosSec = Math.max(0, Math.min(Math.floor(nowMs / 1000) + 120, Math.trunc(posSec)));

    accepted.push({
      icao24,
      callsign: cleanCallsign(readStringCell(row, 1)),
      originCountry: readStringCell(row, 2).trim().slice(0, 48),
      lat: round4(lat),
      lng: round4(lng),
      altitudeM,
      speedMps,
      headingDeg,
      verticalRateMps,
      onGround,
      category: classifyOpenSkyCategory(categoryCode, onGround),
      squawk: cleanSquawk(readStringCell(row, 14)),
      positionTimeMs: clampedPosSec * 1000,
    });
  }

  const sampled = dedupeAndSampleFlights(accepted, maxFlights, states.length);
  return {
    observedAtMs: Math.trunc(snapshotTimeSec * 1000),
    totalTracked: accepted.length,
    flights: sampled.flights,
    diagnostics: sampled.diagnostics,
  };
}

export function normalizeAdsbLolJson(
  rawJson: string,
  nowMs: number,
  options: { isMilitaryFeed?: boolean; maxFlights?: number; skipSampling?: boolean } = {},
): NormalizedFlightsBatch | null {
  let decoded: ReturnType<typeof JSON.parse>;
  try {
    decoded = JSON.parse(rawJson);
  } catch {
    return null;
  }
  const parsed = adsbLolResponseSchema.safeParse(decoded);
  if (!parsed.success) {
    return null;
  }
  const maxFlights = options.maxFlights ?? MAX_WIRE_FLIGHTS;
  const isMilitaryFeed = options.isMilitaryFeed ?? false;
  const skipSampling = options.skipSampling ?? false;
  const nowField = parsed.data.now;
  const observedAtMs =
    nowField === undefined
      ? nowMs
      : nowField > 1e12
        ? Math.trunc(nowField)
        : Math.trunc(nowField * 1000);
  const rawList = parsed.data.ac ?? parsed.data.aircraft ?? [];
  const accepted: Array<AircraftTelemetry> = [];

  for (let i = 0; i < rawList.length; i += 1) {
    const parsedItem = adsbLolAircraftSchema.safeParse(rawList[i]);
    if (!parsedItem.success) {
      continue;
    }
    const item = parsedItem.data;
    const icao24 = (item.hex ?? "").trim().toLowerCase();
    if (!ICAO24_PATTERN.test(icao24)) {
      continue;
    }
    const lat = item.lat ?? undefined;
    const lng = item.lon ?? undefined;
    if (lat === undefined || lng === undefined || !isValidLatLng(lat, lng)) {
      continue;
    }
    const onGround =
      isStringCell(item.alt_baro) && item.alt_baro.trim().toLowerCase() === "ground";
    const baroFeet = isFiniteNumberCell(item.alt_baro) ? item.alt_baro : null;
    const geomFeet = isFiniteNumberCell(item.alt_geom) ? item.alt_geom : null;
    const bestFeet = geomFeet ?? baroFeet;
    const altitudeM =
      bestFeet === null
        ? onGround
          ? 0
          : null
        : Math.max(-500, Math.min(35_000, Math.round(bestFeet * FEET_TO_METERS)));
    const gsKnots = item.gs ?? null;
    const speedMps =
      gsKnots === null
        ? null
        : Math.max(0, Math.min(1200, Math.round(gsKnots * KNOTS_TO_MPS * 10) / 10));
    const headingDeg = normalizeHeading(item.track ?? item.true_heading ?? null);
    const rawRateFpm = item.geom_rate ?? item.baro_rate ?? null;
    const verticalRateMps = rawRateFpm === null ? null : round1(rawRateFpm * FPM_TO_MPS);
    const seenAgeSec = Math.max(0, Math.min(300, item.seen_pos ?? item.seen ?? 0));
    const posTimeMs = Math.max(0, Math.trunc(observedAtMs - seenAgeSec * 1000));
    const dbFlags = item.dbFlags ?? 0;
    const isMilitary = isMilitaryFeed || (dbFlags & 1) === 1;
    const rawSquawk = item.squawk ?? "";

    accepted.push({
      icao24,
      callsign: cleanCallsign(item.flight ?? ""),
      originCountry: "",
      lat: round4(lat),
      lng: round4(lng),
      altitudeM,
      speedMps,
      headingDeg,
      verticalRateMps,
      onGround,
      category: classifyAdsbEmitter(item.category ?? "", onGround, isMilitary),
      squawk: cleanSquawk(rawSquawk),
      positionTimeMs: posTimeMs,
    });
  }

  if (skipSampling) {
    return {
      observedAtMs,
      totalTracked: accepted.length,
      flights: accepted,
      diagnostics: {
        receivedCount: rawList.length,
        uniqueCount: accepted.length,
        duplicateCoordCount: 0,
        microCellFilteredCount: 0,
      },
    };
  }

  const sampled = dedupeAndSampleFlights(accepted, maxFlights, rawList.length);
  return {
    observedAtMs,
    totalTracked: accepted.length,
    flights: sampled.flights,
    diagnostics: sampled.diagnostics,
  };
}

export function encodeFlightsPayload(params: {
  provider: "opensky" | "adsb-lol";
  coverage: FlightCoverage;
  freshness: "live" | "stale";
  observedAtMs: number;
  totalTracked: number;
  staleReason: string | null;
  flights: ReadonlyArray<AircraftTelemetry>;
  diagnostics?: FlightsDiagnosticsMeta | undefined;
}): FlightsApiPayload {
  const wire: Array<FlightWireTuple> = params.flights.map((f) => [
    f.icao24,
    f.callsign,
    f.originCountry,
    f.lat,
    f.lng,
    f.altitudeM,
    f.speedMps,
    f.headingDeg,
    f.verticalRateMps,
    f.onGround ? 1 : 0,
    categoryToIndex(f.category),
    f.squawk,
    Math.trunc(f.positionTimeMs / 1000),
  ]);
  return {
    v: 1,
    provider: params.provider,
    coverage: params.coverage,
    freshness: params.freshness,
    observedAtMs: Math.trunc(params.observedAtMs),
    totalTracked: Math.max(0, Math.trunc(params.totalTracked)),
    staleReason: params.staleReason,
    flights: wire,
    diagnostics: params.diagnostics,
  };
}

export function decodeFlightsPayload(rawJson: string): FlightsSnapshot | null {
  let decoded: ReturnType<typeof JSON.parse>;
  try {
    decoded = JSON.parse(rawJson);
  } catch {
    return null;
  }
  const parsed = flightsApiPayloadSchema.safeParse(decoded);
  if (!parsed.success) {
    return null;
  }
  const data = parsed.data;
  const flights: Array<AircraftTelemetry> = data.flights.map((row) => ({
    icao24: row[0],
    callsign: row[1],
    originCountry: row[2],
    lat: row[3],
    lng: row[4],
    altitudeM: row[5],
    speedMps: row[6],
    headingDeg: row[7],
    verticalRateMps: row[8],
    onGround: row[9] === 1,
    category: indexToCategory(row[10]),
    squawk: row[11],
    positionTimeMs: row[12] * 1000,
  }));
  return {
    provider: data.provider,
    coverage: data.coverage,
    freshness: data.freshness,
    observedAtMs: data.observedAtMs,
    totalTracked: data.totalTracked,
    staleReason: data.staleReason,
    flights,
    diagnostics: data.diagnostics,
  };
}
