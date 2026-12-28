import { z } from "zod";

export type LaunchEventKind = "active" | "upcoming" | "historical" | "simulated";

export type LaunchFeedProvider =
  | "launch-library-2"
  | "launch-library-2-dev"
  | "rocketlaunch-live"
  | "demo";

export type LaunchFeedFreshness = "live" | "stale" | "offline" | "demo";

export type RocketLaunchRecord = {
  id: string;
  name: string;
  vehicle: string;
  agency: string;
  padName: string;
  country: string;
  padLat: number;
  padLng: number;
  azimuthDeg: number;
  targetOrbit: string;
  apexKm: number;
  netMs: number;
  statusLabel: string;
  eventKind: LaunchEventKind;
  cycleOffsetSec: number;
};

export const rocketLaunchSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(120),
  vehicle: z.string().max(64),
  agency: z.string().max(64),
  padName: z.string().max(96),
  country: z.string().max(48),
  padLat: z.number().min(-90).max(90),
  padLng: z.number().min(-180).max(180),
  azimuthDeg: z.number().min(0).max(360),
  targetOrbit: z.string().max(32),
  apexKm: z.number().min(120).max(40_000),
  netMs: z.number().int(),
  statusLabel: z.string().max(48),
  eventKind: z.enum(["active", "upcoming", "historical", "simulated"]),
  cycleOffsetSec: z.number().min(0),
});

export const launchesApiPayloadSchema = z.object({
  v: z.literal(1),
  provider: z.enum(["launch-library-2", "launch-library-2-dev", "rocketlaunch-live"]),
  freshness: z.enum(["live", "stale"]),
  observedAtMs: z.number().int().min(0),
  staleReason: z.string().nullable(),
  launches: z.array(rocketLaunchSchema),
});

export type LaunchesApiPayload = z.infer<typeof launchesApiPayloadSchema>;

export type LaunchesSnapshot = {
  provider: LaunchFeedProvider;
  freshness: LaunchFeedFreshness;
  observedAtMs: number;
  staleReason: string | null;
  launches: Array<RocketLaunchRecord>;
};
