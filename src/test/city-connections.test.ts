import { describe, expect, it } from "vitest";

import { CITY_ROUTES } from "@/lib/city-connections";

describe("geographic city connections", () => {
  it("connects Shanghai to New York and Madrid at their populated-place coordinates", () => {
    const routes = CITY_ROUTES.filter((route) => route.from === "Shanghai");
    expect(routes).toEqual([
      {
        from: "Shanghai",
        to: "New York",
        fromLat: 31.218398,
        fromLng: 121.434559,
        toLat: 40.721562,
        toLng: -73.995718,
      },
      {
        from: "Shanghai",
        to: "Madrid",
        fromLat: 31.218398,
        fromLng: 121.434559,
        toLat: 40.401972,
        toLng: -3.685297,
      },
    ]);
  });
});
