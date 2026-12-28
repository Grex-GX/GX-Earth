import { z } from "zod";

// Waypoint pair ordered as [latDeg, lngDeg].
export type CableWaypoint = readonly [number, number];

export type CableLandingStation = {
  name: string;
  lat: number;
  lng: number;
};

export type SubmarineCableRecord = {
  id: string;
  name: string;
  corridor: string;
  operator: string;
  capacityTbps: number | null;
  rfsYear: number;
  lengthKm: number;
  landingPoints: ReadonlyArray<string>;
  landingStations: ReadonlyArray<CableLandingStation>;
  segments: ReadonlyArray<ReadonlyArray<CableWaypoint>>;
  sourceKind: "curated" | "geojson" | "demo";
};

export type SubmarineCableProvider = {
  id: string;
  label: string;
  load: (signal?: AbortSignal) => Promise<ReadonlyArray<SubmarineCableRecord>>;
};

export const geoJsonCableFeatureSchema = z.object({
  type: z.literal("Feature"),
  id: z.union([z.string(), z.number()]).optional(),
  properties: z
    .object({
      id: z.string().optional(),
      name: z.string().min(1),
      corridor: z.string().optional(),
      operator: z.string().optional(),
      capacityTbps: z.number().positive().optional(),
      rfsYear: z.number().int().optional(),
      lengthKm: z.number().positive().optional(),
      landingPoints: z.array(z.string()).optional(),
    })
    .optional(),
  geometry: z.union([
    z.object({
      type: z.literal("LineString"),
      coordinates: z.array(z.tuple([z.number(), z.number()])),
    }),
    z.object({
      type: z.literal("MultiLineString"),
      coordinates: z.array(z.array(z.tuple([z.number(), z.number()]))),
    }),
  ]),
});

export const geoJsonCableCollectionSchema = z.object({
  type: z.literal("FeatureCollection"),
  features: z.array(geoJsonCableFeatureSchema),
});
