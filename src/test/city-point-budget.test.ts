import { describe, expect, it } from "vitest";
import { CITY_POINT_DENSITY } from "@/lib/earth-config";
import { expandCityClusters } from "@/lib/city-clusters";

const city = {
  positions: new Float32Array([0, 0, 1.008]),
  weights: new Float32Array([1]),
  phases: new Float32Array([0]),
  count: 1,
};
describe("population-weighted detail point budgets", () => {
  it("reduces desktop metro detail from 48 to 22 satellite lights without removing its anchor", () => {
    const result = expandCityClusters(city, CITY_POINT_DENSITY.desktop);
    expect(result.count).toBe(23);
    expect(Array.from(result.positions.slice(0, 3))).toEqual(Array.from(city.positions));
  });
  it("reduces phone metro detail from 16 to 9 satellite lights", () => {
    expect(expandCityClusters(city, CITY_POINT_DENSITY.mobile).count).toBe(10);
  });
});
