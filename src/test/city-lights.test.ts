import { describe, expect, it } from "vitest";

import { decodeCityLights } from "@/lib/city-lights";

function fixture(): ArrayBuffer {
  const buffer = new ArrayBuffer(8 + 2 * 5 * 4);
  const view = new DataView(buffer);
  view.setUint32(0, 0x33_43_58_47, true);
  view.setUint32(4, 2, true);
  const values = [1, 2, 3, 0.25, 0.5, 4, 5, 6, 1, 0.75];
  values.forEach((value, index) => {
    view.setFloat32(8 + index * 4, value, true);
  });
  return buffer;
}

describe("city-light geometry", () => {
  it("decodes every populated place into independent position and importance attributes", () => {
    const cities = decodeCityLights(fixture());
    expect(cities.count).toBe(2);
    expect(Array.from(cities.positions)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(Array.from(cities.weights)).toEqual([0.25, 1]);
    expect(Array.from(cities.phases)).toEqual([0.5, 0.75]);
  });

  it("rejects truncated data instead of rendering misplaced cities", () => {
    expect(() => decodeCityLights(fixture().slice(0, -4))).toThrow("Truncated city-light data");
  });

  it("rejects an unrelated binary payload", () => {
    const buffer = fixture();
    new DataView(buffer).setUint32(0, 0, true);
    expect(() => decodeCityLights(buffer)).toThrow("Invalid city-light header");
  });
});
