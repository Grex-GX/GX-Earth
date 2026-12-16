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
    <div className="w-full md:w-52 landscape-phone:w-40">
      <div className="flex items-baseline justify-between gap-3">
        <p className="hud-label text-foreground/80">Surface scan</p>
        <p className="font-mono text-xs tracking-wider text-hud">{value.toFixed(1)}%</p>
      </div>
      <div className="mt-1.5 h-0.5 w-full overflow-hidden bg-hud/15">
        <div className="h-full bg-hud shadow-glow" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
