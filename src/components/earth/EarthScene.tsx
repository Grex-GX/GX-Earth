import { Environment, Lightformer, PerformanceMonitor, Stars } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Suspense, useState } from "react";
import type { ReactElement } from "react";

import type { ExperienceMode } from "@/lib/earth-config";
import { CameraRig } from "./CameraRig";
import { Earth } from "./Earth";
import { OrbitRing } from "./OrbitRing";
import { useQualityTier } from "./useQualityTier";

export function EarthScene({
  mode,
  onReady,
}: {
  mode: ExperienceMode;
  onReady: () => void;
}): ReactElement {
  const tier = useQualityTier();
  const [degraded, setDegraded] = useState(false);
  const maxDpr = degraded ? 1 : tier.maxDpr;

  return (
    <Canvas
      className="absolute inset-0"
      dpr={[1, maxDpr]}
      gl={{ antialias: tier.antialias, powerPreference: "high-performance" }}
    >
      <PerformanceMonitor
        onDecline={() => {
          setDegraded(true);
        }}
      />
      <color attach="background" args={["#03060d"]} />
      <ambientLight intensity={0.14} />
      <directionalLight position={[-4, 2.5, 4]} intensity={3.6} color="#eaf4ff" />
      <pointLight position={[5, -2, -3]} intensity={6} color="#2a5cff" />
      <Environment resolution={64}>
        <Lightformer intensity={0.6} position={[0, 5, 0]} scale={[10, 10, 1]} />
        <Lightformer
          intensity={0.5}
          color="#3a7bff"
          position={[5, 0, -2]}
          rotation-y={-Math.PI / 2}
          scale={[20, 2, 1]}
        />
      </Environment>
      <Stars radius={80} depth={40} count={tier.stars} factor={3} saturation={0} fade speed={0.4} />
      <Suspense fallback={null}>
        <Earth segments={tier.segments} onReady={onReady} />
      </Suspense>
      <OrbitRing visible={mode === "landing"} />
      <CameraRig mode={mode} />
    </Canvas>
  );
}
