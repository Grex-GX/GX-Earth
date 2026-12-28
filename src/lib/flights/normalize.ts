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
  hex: z.string().optional(),
  flight: z.string().optional(),
  lat: z.number().finite().optional(),
  lon: z.number().finite().optional(),
  alt_baro: z.union([z.number().finite(), z.string()]).optional(),
  alt_geom: z.number().finite().optional(),
  gs: z.number().finite().optional(),
  track: z.number().finite().optional(),
  baro_rate: z.number().finite().optional(),
  geom_rate: z.number().finite().optional(),
  squawk: z.string().optional(),
  category: z.string().optional(),
  seen_pos: z.number().finite().optional(),
  seen: z.number().finite().optional(),
  dbFlags: z.number().finite().optional(),
});

const adsbLolResponseSchema = z.object({
  now: z.number().finite().optional(),
  ac: z.array(adsbLolAircraftSchema).optional(),
  aircraft: z.array(adsbLolAircraftSchema).optional(),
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

// Two-stage anti-clustering and density-preserving global sampler:
// 1. De-overlap inside 0.25 deg x 0.25 deg micro-cells (1 highest-altitude moving aircraft per cell first).
// 2. Distribute macro quotas across 10 deg x 10 deg cells via sqrt(count) weighting so dense EU/US
//    corridors stay naturally dense while sparse regions (SA, AF, OC, ATL, PAC) remain visible.
const MICRO_CELL_DEG = 0.25;
const MICRO_LNG_BINS = Math.round(360 / MICRO_CELL_DEG);
const MACRO_CELL_DEG = 10;
const MACRO_LAT_BINS = Math.round(180 / MACRO_CELL_DEG);
const MACRO_LNG_BINS = Math.round(360 / MACRO_CELL_DEG);

function pickAltitudeScore(item: AircraftTelemetry): number {
  const alt = item.altitudeM ?? 0;
  const movingBonus = item.speedMps !== null && item.speedMps > 20 ? 50_000 : 0;
  return movingBonus + alt;
}

type MicroCellSplit = {
  primary: Array<AircraftTelemetry>;
  overflow: Array<AircraftTelemetry>;
};

function splitByMicroCell(list: ReadonlyArray<AircraftTelemetry>): MicroCellSplit {
  const bestByCell = new Map<number, AircraftTelemetry>();
  const overflow: Array<AircraftTelemetry> = [];

  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    if (item === undefined) {
      continue;
    }
    const latBin = Math.max(0, Math.min(Math.round(180 / MICRO_CELL_DEG) - 1, Math.floor((item.lat + 90) / MICRO_CELL_DEG)));
    const normLng = (((item.lng + 180) % 360) + 360) % 360;
    const lngBin = Math.max(0, Math.min(MICRO_LNG_BINS - 1, Math.floor(normLng / MICRO_CELL_DEG)));
    const key = latBin * MICRO_LNG_BINS + lngBin;

    const current = bestByCell.get(key);
    if (current === undefined) {
      bestByCell.set(key, item);
      continue;
    }
    if (pickAltitudeScore(item) > pickAltitudeScore(current)) {
      bestByCell.set(key, item);
      overflow.push(current);
    } else {
      overflow.push(item);
    }
  }

  return {
    primary: Array.from(bestByCell.values()),
    overflow,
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

function sampleLayer(
  list: ReadonlyArray<AircraftTelemetry>,
  maxCount: number,
): Array<AircraftTelemetry> {
  if (maxCount <= 0 || list.length === 0) {
    return [];
  }
  if (list.length <= maxCount) {
    return [...list];
  }
  const { primary, overflow } = splitByMicroCell(list);
  if (primary.length >= maxCount) {
    return selectWithSqrtMacroQuotas(primary, maxCount);
  }
  const extra = selectWithSqrtMacroQuotas(overflow, maxCount - primary.length);
  return [...primary, ...extra];
}

export function sampleFlightsUniformly(
  flights: ReadonlyArray<AircraftTelemetry>,
  maxCount: number,
): Array<AircraftTelemetry> {
  if (maxCount <= 0) {
    return [];
  }
  const airborne: Array<AircraftTelemetry> = [];
  const grounded: Array<AircraftTelemetry> = [];
  for (let i = 0; i < flights.length; i += 1) {
    const item = flights[i];
    if (item === undefined) {
      continue;
    }
    if (item.onGround) {
      grounded.push(item);
    } else {
      airborne.push(item);
    }
  }
  if (airborne.length >= maxCount) {
    return sampleLayer(airborne, maxCount);
  }
  const remaining = maxCount - airborne.length;
  if (grounded.length <= remaining) {
    return [...airborne, ...grounded];
  }
  return [...airborne, ...sampleLayer(grounded, remaining)];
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
): { observedAtMs: number; totalTracked: number; flights: Array<AircraftTelemetry> } | null {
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

  return {
    observedAtMs: Math.trunc(snapshotTimeSec * 1000),
    totalTracked: accepted.length,
    flights: sampleFlightsUniformly(accepted, maxFlights),
  };
}

export function normalizeAdsbLolJson(
  rawJson: string,
  nowMs: number,
  options: { isMilitaryFeed?: boolean; maxFlights?: number } = {},
): { observedAtMs: number; totalTracked: number; flights: Array<AircraftTelemetry> } | null {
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
  const nowField = parsed.data.now;
  const observedAtMs =
    nowField === undefined
      ? nowMs
      : nowField > 1e12
        ? Math.trunc(nowField)
        : Math.trunc(nowField * 1000);
  const aircraft = parsed.data.ac ?? parsed.data.aircraft ?? [];
  const accepted: Array<AircraftTelemetry> = [];

  for (let i = 0; i < aircraft.length; i += 1) {
    const item = aircraft[i];
    if (item === undefined) {
      continue;
    }
    const icao24 = (item.hex ?? "").trim().toLowerCase();
    if (!ICAO24_PATTERN.test(icao24)) {
      continue;
    }
    const lat = item.lat;
    const lng = item.lon;
    if (lat === undefined || lng === undefined || !isValidLatLng(lat, lng)) {
      continue;
    }
    const onGround =
      isStringCell(item.alt_baro) && item.alt_baro.trim().toLowerCase() === "ground";
    const baroFeet = isFiniteNumberCell(item.alt_baro) ? item.alt_baro : null;
    const geomFeet = item.alt_geom ?? null;
    const bestFeet = geomFeet ?? baroFeet;
    const altitudeM =
      bestFeet === null
        ? onGround
          ? 0
          : null
        : Math.max(-500, Math.min(35_000, Math.round(bestFeet * FEET_TO_METERS)));
    const speedMps =
      item.gs === undefined
        ? null
        : Math.max(0, Math.min(1200, Math.round(item.gs * KNOTS_TO_MPS * 10) / 10));
    const headingDeg = normalizeHeading(item.track ?? null);
    const rawRateFpm = item.geom_rate ?? item.baro_rate ?? null;
    const verticalRateMps = rawRateFpm === null ? null : round1(rawRateFpm * FPM_TO_MPS);
    const seenAgeSec = Math.max(0, Math.min(300, item.seen_pos ?? item.seen ?? 0));
    const posTimeMs = Math.max(0, Math.trunc(observedAtMs - seenAgeSec * 1000));
    const dbFlags = item.dbFlags ?? 0;
    const isMilitary = isMilitaryFeed || (dbFlags & 1) === 1;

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
      squawk: cleanSquawk(item.squawk ?? ""),
      positionTimeMs: posTimeMs,
    });
  }

  return {
    observedAtMs,
    totalTracked: accepted.length,
    flights: sampleFlightsUniformly(accepted, maxFlights),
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
  };
}
