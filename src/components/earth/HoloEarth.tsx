import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { ReactElement } from "react";
import type { Group } from "three";

import {
  CAMERA_FOV,
  DETAIL_EASE,
  EARTH_SPIN,
  EARTH_START_YAW,
  EARTH_TILT,
  HOLO_BLUE,
  HOLO_CYAN,
  LANDING_DOT_SHARE,
  LAND_DOT_SIZE,
  OCEAN_DOT_SIZE,
  SCAN_SPEED,
} from "@/lib/earth-config";
import type { ExperienceMode } from "@/lib/earth-config";
import { Atmosphere } from "./Atmosphere";
import { DotLayer } from "./holo/DotLayer";
import { FloatingParticles } from "./holo/FloatingParticles";
import { GridLines } from "./holo/GridLines";
import { HoloShells } from "./holo/HoloShells";
import { OrbitalSystem } from "./holo/OrbitalSystem";
import { PulseLines } from "./holo/PulseLines";
import { createSharedUniforms } from "./holo/uniforms";
import { useLandMask } from "./holo/useLandMask";
import type { QualityTier } from "./useQualityTier";

const HALF_FOV_TAN = Math.tan(((CAMERA_FOV / 2) * Math.PI) / 180);

// One holographic planet for both screens; `detail` eases in extra layers while exploring.
export function HoloEarth({
  mode,
  tier,
  extras,
  onReady,
}: {
  mode: ExperienceMode;
  tier: QualityTier;
  extras: boolean;
  onReady: () => void;
}): ReactElement {
  const mask = useLandMask();
  const shared = useMemo(createSharedUniforms, []);
  const spin = useRef<Group>(null);
  const reported = useRef(false);

  useEffect(() => {
    if (tier.reducedMotion) {
      shared.uDetail.value = mode === "exploring" ? 1 : 0;
    }
  }, [mode, tier.reducedMotion, shared]);

  // Single stepper for the hologram: time, detail blend, scan line, spin, point scale.
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const motion = tier.reducedMotion ? 0 : 1;
    shared.uTime.value += dt * motion;
    const target = mode === "exploring" ? 1 : 0;
    shared.uDetail.value += (target - shared.uDetail.value) * (1 - Math.exp(-DETAIL_EASE * dt));
    shared.uScanY.value = Math.sin(shared.uTime.value * SCAN_SPEED) * 1.05;
    shared.uScale.value = (state.size.height * state.viewport.dpr) / (2 * HALF_FOV_TAN);
    if (spin.current !== null) {
      spin.current.rotation.y += EARTH_SPIN * dt * motion;
    }
    if (mask !== null && !reported.current) {
      reported.current = true;
      onReady();
    }
  });

  return (
    <group rotation={[EARTH_TILT * 0.4, 0, 0.08]}>
      <group ref={spin} rotation={[0, EARTH_START_YAW, 0]}>
        <mesh>
          <sphereGeometry args={[0.985, tier.segments, tier.segments]} />
          <meshBasicMaterial color="#020a18" />
        </mesh>
        <HoloShells shared={shared} segments={tier.segments} geodesic={extras} />
        <GridLines shared={shared} fine={extras} />
        {mask === null ? null : (
          <>
            <DotLayer
              mask={mask}
              total={tier.landTotal}
              land
              size={LAND_DOT_SIZE}
              share={LANDING_DOT_SHARE}
              intensity={0.95}
              color={HOLO_CYAN}
              hot="#d8f6ff"
              shared={shared}
            />
            <DotLayer
              mask={mask}
              total={tier.oceanTotal}
              land={false}
              size={OCEAN_DOT_SIZE}
              share={0.35}
              intensity={0.32}
              color={HOLO_BLUE}
              hot={HOLO_CYAN}
              shared={shared}
            />
          </>
        )}
        {extras ? <PulseLines kind="connections" shared={shared} /> : null}
      </group>
      <Atmosphere segments={tier.segments} />
      {extras ? (
        <>
          <PulseLines kind="orbits" shared={shared} />
          <FloatingParticles count={tier.particles} shared={shared} />
          <OrbitalSystem shared={shared} />
        </>
      ) : null}
    </group>
  );
}
