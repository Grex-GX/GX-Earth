import { z } from "zod";

export const AIRCRAFT_CATEGORIES = [
  "airliner",
  "regional",
  "business",
  "light",
  "helicopter",
  "military",
  "ground",
  "other",
] as const;

export type AircraftCategory = (typeof AIRCRAFT_CATEGORIES)[number];

export type FlightFeedFreshness = "live" | "stale" | "offline" | "demo";

export type FlightFeedProvider = "opensky" | "adsb-lol" | "demo";

export type FlightCoverage = "global" | "regional";

export type AircraftTelemetry = {
  icao24: string;
  callsign: string;
  originCountry: string;
  lat: number;
  lng: number;
  altitudeM: number | null;
  speedMps: number | null;
  headingDeg: number | null;
  verticalRateMps: number | null;
  onGround: boolean;
  category: AircraftCategory;
  squawk: string;
  positionTimeMs: number;
};

// Compact wire tuple keeps JSON payloads ~55% smaller over mobile networks:
// [icao24, callsign, country, lat, lng, altM, speedMps, headingDeg, vRateMps, onGround(0|1), catIdx, squawk, posTimeSec]
export type FlightWireTuple = [
  string,
  string,
  string,
  number,
  number,
  number | null,
  number | null,
  number | null,
  number | null,
  0 | 1,
  number,
  string,
  number,
];

export const flightWireTupleSchema = z.tuple([
  z.string().min(4).max(12),
  z.string().max(16),
  z.string().max(64),
  z.number().min(-90).max(90),
  z.number().min(-180).max(180),
  z.number().nullable(),
  z.number().nullable(),
  z.number().nullable(),
  z.number().nullable(),
  z.union([z.literal(0), z.literal(1)]),
  z.number().int().min(0).max(AIRCRAFT_CATEGORIES.length - 1),
  z.string().max(8),
  z.number().int().min(0),
]);

export const flightsDiagnosticsMetaSchema = z.object({
  receivedCount: z.number().int().min(0),
  uniqueCount: z.number().int().min(0),
  duplicateCoordCount: z.number().int().min(0),
  microCellFilteredCount: z.number().int().min(0),
});

export type FlightsDiagnosticsMeta = z.infer<typeof flightsDiagnosticsMetaSchema>;

export const flightsApiPayloadSchema = z.object({
  v: z.literal(1),
  provider: z.enum(["opensky", "adsb-lol"]),
  coverage: z.enum(["global", "regional"]),
  freshness: z.enum(["live", "stale"]),
  observedAtMs: z.number().int().min(0),
  totalTracked: z.number().int().min(0),
  staleReason: z.string().nullable(),
  flights: z.array(flightWireTupleSchema),
  diagnostics: flightsDiagnosticsMetaSchema.optional(),
});

export type FlightsApiPayload = z.infer<typeof flightsApiPayloadSchema>;

export type FlightsSnapshot = {
  provider: FlightFeedProvider;
  coverage: FlightCoverage;
  freshness: FlightFeedFreshness;
  observedAtMs: number;
  totalTracked: number;
  staleReason: string | null;
  flights: Array<AircraftTelemetry>;
  diagnostics?: FlightsDiagnosticsMeta | undefined;
};

export function categoryToIndex(category: AircraftCategory): number {
  const idx = AIRCRAFT_CATEGORIES.indexOf(category);
  return idx >= 0 ? idx : AIRCRAFT_CATEGORIES.length - 1;
}

export function indexToCategory(index: number): AircraftCategory {
  return AIRCRAFT_CATEGORIES[index] ?? "other";
}
