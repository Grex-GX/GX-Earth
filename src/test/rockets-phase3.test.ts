import { describe, expect, it } from "vitest";

import { DEMO_LAUNCH_COUNT, generateDemoLaunchesSnapshot } from "@/lib/rockets/demo-launches";
import {
  createLaunchesGateway,
  decodeLaunchesPayload,
  normalizeLaunchLibraryJson,
} from "@/lib/rockets/server-gateway";
import {
  computeRocketFlightState,
  sampleLaunchTrajectory,
} from "@/lib/rockets/trajectory";

describe("Phase C rockets, launch trajectories and /api/launches gateway", () => {
  it("distinguishes simulated, upcoming and historical DEMO launches with coherent 3D ascent arcs", () => {
    const t0 = Date.UTC(2026, 11, 28, 12, 0, 0);
    const snap = generateDemoLaunchesSnapshot(t0);
    expect(snap.provider).toBe("demo");
    expect(snap.freshness).toBe("demo");
    expect(snap.launches.length).toBe(DEMO_LAUNCH_COUNT);

    const sim = snap.launches.find((l) => l.eventKind === "simulated");
    const upcoming = snap.launches.find((l) => l.eventKind === "upcoming");
    const historical = snap.launches.find((l) => l.eventKind === "historical");
    expect(sim).toBeDefined();
    expect(upcoming).toBeDefined();
    expect(historical).toBeDefined();

    if (sim !== undefined) {
      const s0 = computeRocketFlightState(sim, t0);
      const s1 = computeRocketFlightState(sim, t0 + 90_000);
      const arc = sampleLaunchTrajectory(sim, 20);
      expect(arc.length).toBe(21);
      // Ascent curve climbs above globe surface (r > 1.003).
      const startPt = arc[0];
      const endPt = arc[20];
      expect(startPt).toBeDefined();
      expect(endPt).toBeDefined();
      if (startPt !== undefined && endPt !== undefined) {
        const rStart = Math.hypot(startPt[0], startPt[1], startPt[2]);
        const rEnd = Math.hypot(endPt[0], endPt[1], endPt[2]);
        expect(rEnd).toBeGreaterThan(rStart);
      }
      expect(s0.localPosition).not.toEqual(s1.localPosition);
    }

    if (upcoming !== undefined) {
      const u = computeRocketFlightState(upcoming, t0);
      expect(u.isInFlight).toBe(false);
      expect(u.stageLabel).toBe("PRE-LAUNCH");
    }

    if (historical !== undefined) {
      const h = computeRocketFlightState(historical, t0);
      expect(h.isInFlight).toBe(false);
      expect(h.stageLabel).toBe("MISSION COMPLETE");
    }
  });

  it("normalizes Launch Library 2 payloads and caches /api/launches", async () => {
    const nowMs = Date.UTC(2026, 11, 28, 12, 0, 0);
    const sampleLl2 = JSON.stringify({
      results: [
        {
          id: "ll2-active-1",
          name: "Falcon 9 | Starlink Group 12",
          net: new Date(nowMs - 120_000).toISOString(),
          status: { id: 6, abbrev: "In Flight" },
          rocket: { configuration: { name: "Falcon 9 Block 5" } },
          launch_service_provider: { name: "SpaceX" },
          mission: { orbit: { abbrev: "LEO" } },
          pad: {
            name: "LC-39A",
            latitude: "28.608",
            longitude: "-80.604",
            country: { name: "United States" },
          },
        },
        {
          id: "ll2-hist-1",
          name: "Ariane 6 | Galileo",
          net: new Date(nowMs - 86_400_000).toISOString(),
          status: { id: 3, abbrev: "Success" },
          rocket: { configuration: { name: "Ariane 62" } },
          launch_service_provider: { name: "Arianespace" },
          mission: { orbit: { abbrev: "MEO" } },
          pad: {
            name: "ELA-4",
            latitude: 5.239,
            longitude: -52.769,
            country: { name: "French Guiana" },
          },
        },
      ],
    });

    const parsed = normalizeLaunchLibraryJson(sampleLl2, nowMs);
    expect(parsed?.length).toBe(2);
    expect(parsed?.[0]?.eventKind).toBe("active");
    expect(parsed?.[1]?.eventKind).toBe("historical");

    let calls = 0;
    const gateway = createLaunchesGateway({
      now: () => nowMs,
      fetchImpl: () => {
        calls += 1;
        return Promise.resolve(new Response(sampleLl2, { status: 200 }));
      },
    });
    const r1 = await gateway(new Request("https://earth.gxspace.tech/api/launches"));
    expect(r1.status).toBe(200);
    expect(r1.headers.get("x-launches-cache")).toBe("MISS");
    const decoded = decodeLaunchesPayload(await r1.text());
    expect(decoded?.launches.length).toBe(2);

    const r2 = await gateway(new Request("https://earth.gxspace.tech/api/launches"));
    expect(r2.headers.get("x-launches-cache")).toBe("HIT");
    expect(calls).toBe(1);
  });
});
