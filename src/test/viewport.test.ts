import { describe, expect, it } from "vitest";

import { viewportKind } from "@/lib/earth-config";

describe("viewportKind responsive classification", () => {
  it("classifies standard desktop viewports", () => {
    expect(viewportKind(1440, 900)).toBe("desktop");
    expect(viewportKind(1024, 768)).toBe("desktop");
    expect(viewportKind(768, 600)).toBe("desktop");
  });

  it("classifies mobile portrait viewports", () => {
    expect(viewportKind(390, 844)).toBe("mobile-portrait");
    expect(viewportKind(375, 667)).toBe("mobile-portrait");
  });

  it("classifies mobile landscape viewports without affecting desktop", () => {
    expect(viewportKind(844, 390)).toBe("mobile-landscape");
    expect(viewportKind(667, 375)).toBe("mobile-landscape");
    expect(viewportKind(932, 430)).toBe("mobile-landscape");
  });
});
