import { describe, expect, it } from "vitest";

import { CITY_ROUTES, NETWORK_CITIES } from "@/lib/city-connections";
import { buildNetworkData, greatCirclePoint, networkPosition } from "@/lib/network-geometry";

function linked(a: string, b: string): boolean {
  return CITY_ROUTES.some(
    (route) => (route.from === a && route.to === b) || (route.from === b && route.to === a),
  );
}

describe("geographic city connections", () => {
  it("connects Shanghai to New York and Madrid at their populated-place coordinates", () => {
    const routes = CITY_ROUTES.filter((route) => route.from === "Shanghai");
    expect(routes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          from: "Shanghai",
          to: "New York",
          fromLat: 31.218398,
          fromLng: 121.434559,
          toLat: 40.721562,
          toLng: -73.995718,
        }),
        expect.objectContaining({
          from: "Shanghai",
          to: "Madrid",
          fromLat: 31.218398,
          fromLng: 121.434559,
          toLat: 40.401972,
          toLng: -3.685297,
        }),
      ]),
    );
  });
  it("connects all 29 specified cities with 42 unique routes, without a complete graph", () => {
    expect(NETWORK_CITIES).toHaveLength(29);
    expect(CITY_ROUTES).toHaveLength(42);
    const pairs = CITY_ROUTES.map((route) => [route.from, route.to].toSorted().join("/"));
    expect(new Set(pairs).size).toBe(42);
    for (const city of NETWORK_CITIES) {
      expect(CITY_ROUTES.some((route) => route.from === city.name || route.to === city.name)).toBe(
        true,
      );
      expect(Math.abs(city.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(city.lng)).toBeLessThanOrEqual(180);
    }
  });
  it("forms natural regional triangles in China and Spain", () => {
    for (const [a, b, c] of [
      ["Shenzhen", "Guangzhou", "Hong Kong"],
      ["Madrid", "Barcelona", "Zaragoza"],
    ]) {
      if (a === undefined || b === undefined || c === undefined) {
        throw new Error("Missing triangle city");
      }
      expect(linked(a, b) && linked(b, c) && linked(c, a)).toBe(true);
    }
  });
  it("anchors great-circle endpoints and follows uniform angular progress", () => {
    const a = networkPosition(0, 0);
    const b = networkPosition(0, 90);
    expect(greatCirclePoint(a, b, 0, 0.1).distanceTo(a.clone().multiplyScalar(1.012))).toBeLessThan(
      0.000001,
    );
    expect(greatCirclePoint(a, b, 1, 0.1).distanceTo(b.clone().multiplyScalar(1.012))).toBeLessThan(
      0.000001,
    );
    const quarter = greatCirclePoint(a, b, 0.25, 0.1);
    expect(Math.acos(a.dot(quarter.clone().normalize()))).toBeCloseTo(Math.PI / 8, 6);
    expect(quarter.length()).toBeCloseTo(1.012 + Math.sin(Math.PI / 4) * 0.1, 6);
  });
  it("retains every route and city with fewer path segments on mobile", () => {
    const desktop = buildNetworkData(false);
    const mobile = buildNetworkData(true);
    expect(mobile.nodes.length / 3).toBe(29);
    expect(mobile.from.length / 3).toBe(42);
    expect(mobile.positions.length).toBeLessThan(desktop.positions.length);
    expect(mobile.nodes).toEqual(desktop.nodes);
  });
});
