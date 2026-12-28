import { describe, expect, it } from "vitest";

import {
  CURATED_SUBMARINE_CABLES,
  curatedSubmarineCableProvider,
  parseGeoJsonCableCollection,
} from "@/lib/cables/curated-cables";
import {
  buildAllCablePolylines,
  CABLE_SHELL_RADIUS,
  densifyCableSegment,
} from "@/lib/cables/geometry";

describe("Phase D submarine cables dataset, spherical geometry and extensible GeoJSON parser", () => {
  it("loads curated global submarine cables and densifies segments onto the ocean shell", async () => {
    const loaded = await curatedSubmarineCableProvider.load();
    expect(loaded.length).toBe(CURATED_SUBMARINE_CABLES.length);
    expect(loaded.length).toBeGreaterThanOrEqual(20);

    const built = buildAllCablePolylines(loaded);
    expect(built.length).toBe(loaded.length);

    const marea = built.find((c) => c.cable.id === "marea");
    expect(marea).toBeDefined();
    if (marea !== undefined) {
      const pts = marea.polylines[0] ?? [];
      expect(pts.length).toBeGreaterThan(10);
      const first = pts[0];
      expect(first).toBeDefined();
      if (first !== undefined) {
        expect(Math.hypot(first[0], first[1], first[2])).toBeCloseTo(CABLE_SHELL_RADIUS, 4);
      }
    }

    const single = densifyCableSegment([
      [40.0, -70.0],
      [40.0, -10.0],
    ]);
    expect(single.length).toBeGreaterThan(8);
  });

  it("parses external GeoJSON FeatureCollections cleanly for future cable providers", () => {
    const raw = JSON.stringify({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          id: "ext-1",
          properties: {
            name: "Nordic Fiber Link",
            corridor: "North Sea",
            rfsYear: 2025,
            lengthKm: 1200,
            landingPoints: ["Oslo, NO", "Aberdeen, UK"],
          },
          geometry: {
            type: "LineString",
            coordinates: [
              [10.75, 59.91],
              [4.5, 58.2],
              [-2.09, 57.15],
            ],
          },
        },
      ],
    });
    const parsed = parseGeoJsonCableCollection(raw);
    expect(parsed?.length).toBe(1);
    expect(parsed?.[0]?.name).toBe("Nordic Fiber Link");
    expect(parsed?.[0]?.sourceKind).toBe("geojson");
    expect(parsed?.[0]?.segments[0]?.[0]).toEqual([59.91, 10.75]);
  });

  it("ensures all 36 curated real submarine cables have unique IDs and valid ocean coordinates", () => {
    const ids = new Set<string>();
    for (const cable of CURATED_SUBMARINE_CABLES) {
      expect(ids.has(cable.id)).toBe(false);
      ids.add(cable.id);
      expect(cable.segments.length).toBeGreaterThanOrEqual(1);
      for (const seg of cable.segments) {
        expect(seg.length).toBeGreaterThanOrEqual(2);
        for (const [lat, lng] of seg) {
          expect(lat).toBeGreaterThanOrEqual(-90);
          expect(lat).toBeLessThanOrEqual(90);
          expect(lng).toBeGreaterThanOrEqual(-180);
          expect(lng).toBeLessThanOrEqual(180);
        }
      }
    }
    expect(ids.size).toBeGreaterThanOrEqual(36);
  });
});
