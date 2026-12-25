import { PerformanceMonitor } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useRef, useState } from "react";
import type { ReactElement } from "react";

import { DEFAULT_SPACE_THEME } from "@/lib/earth-config";
import type { ExperienceMode } from "@/lib/earth-config";
import type { GestureInput } from "@/lib/gestures/gesture-input";
import { CameraRig } from "./CameraRig";
import { HoloEarth } from "./HoloEarth";
import { OrbitRing } from "./OrbitRing";
import { SpaceEnvironment } from "./space/SpaceEnvironment";
import { useQualityTier } from "./useQualityTier";

export function EarthScene({
  mode,
  gesture,
  onReady,
}: {
  mode: ExperienceMode;
  gesture: GestureInput;
  onReady: () => void;
}): ReactElement {
  const tier = useQualityTier();
  const interacting = useRef(false);
  // 0 = full, 1 = lower pixel ratio, 2 = also drop exploration extras.
  const [degrade, setDegrade] = useState(0);
  const maxDpr = degrade > 0 ? 1 : tier.maxDpr;

  return (
    <Canvas
      className="absolute inset-0"
      dpr={[1, maxDpr]}
      gl={{
        antialias: tier.antialias,
        powerPreference: "high-performance",
        stencil: false,
        alpha: false,
      }}
    >
      <PerformanceMonitor
        bounds={(refreshrate) => [Math.min(30, refreshrate * 0.5), Math.min(55, refreshrate * 0.85)]}
        onDecline={() => {
          setDegrade((d) => Math.min(2, d + 1));
        }}
      />
      <color attach="background" args={["#010308"]} />
      <SpaceEnvironment tier={tier} extras={degrade < 2} theme={DEFAULT_SPACE_THEME} />
      <HoloEarth
        mode={mode}
        tier={tier}
        extras={degrade < 2}
        interacting={interacting}
        onReady={onReady}
      />
      <OrbitRing visible={mode === "landing"} reducedMotion={tier.reducedMotion} />
      <CameraRig mode={mode} instant={tier.reducedMotion} interacting={interacting}
        gesture={gesture}
      />
    </Canvas>
  );
}
