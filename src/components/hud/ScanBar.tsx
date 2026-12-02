import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import { DEMO_SCAN_PERCENT } from "@/lib/earth-config";

const DURATION_MS = 1800;

export function ScanBar(): ReactElement {
  const [value, setValue] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number): void => {
      const t = reduced ? 1 : Math.min(1, (now - start) / DURATION_MS);
      setValue(DEMO_SCAN_PERCENT * (1 - Math.pow(1 - t, 3)));
      if (t < 1) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="w-full md:w-56">
      <p className="hud-label flex justify-between">
        <span>Surface scan</span>
        <span className="text-muted-foreground/70">Demo</span>
      </p>
      <div className="mt-2 h-px w-full bg-hud/15">
        <div className="h-px bg-hud shadow-glow" style={{ width: `${value}%` }} />
      </div>
      <p className="mt-2 font-display text-lg tracking-widest text-foreground">
        {value.toFixed(1)}%
      </p>
    </div>
  );
}
