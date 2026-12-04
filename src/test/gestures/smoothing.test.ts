import { describe, expect, it } from "vitest";

import { createHandSmoother, createOneEuroFilter } from "@/lib/gestures/smoothing";
import { syntheticHand } from "./synthetic-hand";

describe("gesture smoothing", () => {
  it("attenuates small stationary jitter", () => {
    const filter = createOneEuroFilter(1.4, 1.8);
    filter.sample(0.5, 0);
    const values: Array<number> = [];
    for (let i = 1; i <= 30; i += 1) {
      values.push(filter.sample(0.5 + (i % 2 === 0 ? 0.004 : -0.004), i * 33));
    }
    const recent = values.slice(10);
    expect(Math.max(...recent) - Math.min(...recent)).toBeLessThan(0.004);
  });

  it("responds quickly to a deliberate large movement", () => {
    const filter = createOneEuroFilter(1.4, 1.8);
    filter.sample(0, 0);
    const moved = filter.sample(0.2, 33);
    // The first 33 ms frame covers almost half the jump; subsequent frames catch up.
    expect(moved).toBeGreaterThan(0.08);
  });

  it("reset establishes a new reference instead of bridging old and new positions", () => {
    const smoother = createHandSmoother(1.4, 1.8);
    const first = syntheticHand({ x: 0.7 });
    const second = syntheticHand({ x: 0.2 });
    smoother.sample(first, 0);
    smoother.reset();
    const recovered = smoother.sample(second, 100);
    expect(recovered[0]?.x).toBe(0.2);
    expect(recovered[9]?.y).toBe(second[9]?.y);
  });
});
