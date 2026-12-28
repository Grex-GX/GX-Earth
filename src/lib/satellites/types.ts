import { z } from "zod";

export const SATELLITE_CLASSES = [
  "station",
  "navigation",
  "weather",
  "earth-obs",
  "comms",
  "science",
] as const;

export type SatelliteClass = (typeof SATELLITE_CLASSES)[number];

export type SatelliteOrbitRegime = "LEO" | "MEO" | "GEO" | "HEO";

export type SatelliteFeedProvider = "celestrak" | "demo";

export type SatelliteFeedFreshness = "live" | "stale" | "offline" | "demo";

export type SatelliteElement = {
  noradId: string;
  name: string;
  satClass: SatelliteClass;
  epochMs: number;
  meanMotionRevPerDay: number;
  eccentricity: number;
  inclinationDeg: number;
  raanDeg: number;
  argPerigeeDeg: number;
  meanAnomalyDeg: number;
  periodMin: number;
  orbitRegime: SatelliteOrbitRegime;
};

export type PropagatedSatellite = {
  element: SatelliteElement;
  latDeg: number;
  lngDeg: number;
  altitudeKm: number;
  speedKmS: number;
  shellRadius: number;
  localX: number;
  localY: number;
  localZ: number;
};

// Compact wire tuple for /api/satellites:
// [noradId, name, classIdx, epochSec, meanMotion, ecc, incDeg, raanDeg, argpDeg, maDeg]
export type SatelliteWireTuple = [
  string,
  string,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export const satelliteWireTupleSchema = z.tuple([
  z.string().min(1).max(16),
  z.string().min(1).max(48),
  z.number().int().min(0).max(SATELLITE_CLASSES.length - 1),
  z.number().int().min(0),
  z.number().positive().max(25),
  z.number().min(0).max(0.95),
  z.number().min(0).max(180),
  z.number().min(0).max(360),
  z.number().min(0).max(360),
  z.number().min(0).max(360),
]);

export const satellitesDiagnosticsMetaSchema = z.object({
  receivedCount: z.number().int().min(0),
  uniqueIdCount: z.number().int().min(0),
  dockedFilteredCount: z.number().int().min(0),
  colocatedFilteredCount: z.number().int().min(0),
});

export type SatellitesDiagnosticsMeta = z.infer<typeof satellitesDiagnosticsMetaSchema>;

export const satellitesApiPayloadSchema = z.object({
  v: z.literal(1),
  provider: z.literal("celestrak"),
  freshness: z.enum(["live", "stale"]),
  observedAtMs: z.number().int().min(0),
  totalTracked: z.number().int().min(0),
  staleReason: z.string().nullable(),
  satellites: z.array(satelliteWireTupleSchema),
  diagnostics: satellitesDiagnosticsMetaSchema.optional(),
});

export type SatellitesApiPayload = z.infer<typeof satellitesApiPayloadSchema>;

export type SatellitesSnapshot = {
  provider: SatelliteFeedProvider;
  freshness: SatelliteFeedFreshness;
  observedAtMs: number;
  totalTracked: number;
  staleReason: string | null;
  satellites: Array<SatelliteElement>;
  diagnostics?: SatellitesDiagnosticsMeta | undefined;
};

export function satClassToIndex(satClass: SatelliteClass): number {
  const idx = SATELLITE_CLASSES.indexOf(satClass);
  return idx >= 0 ? idx : SATELLITE_CLASSES.length - 1;
}

export function indexToSatClass(idx: number): SatelliteClass {
  return SATELLITE_CLASSES[idx] ?? "science";
}
