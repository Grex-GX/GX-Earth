import { OrbitControls, PerspectiveCamera } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { ReactElement, RefObject } from "react";
import type { PerspectiveCamera as PerspectiveCameraImpl } from "three";

import {
  CAMERA_EASE,
  EXPLORE_FILL_DESKTOP,
  EXPLORE_FILL_PORTRAIT,
  EXPLORE_SHIFT_X_DESKTOP,
  EXPLORE_SHIFT_Y_PORTRAIT,
  LANDING_FILL,
  LANDING_FILL_PORTRAIT,
  MAX_ZOOM_DISTANCE,
  MIN_ZOOM_DISTANCE,
  PORTRAIT_BREAKPOINT,
  CAMERA_FOV,
  fitDistance,
} from "@/lib/earth-config";
import type { ExperienceMode } from "@/lib/earth-config";

// Single stepper for camera framing: eases distance and screen shift per mode.
export function CameraRig({
  mode,
  instant,
  interacting,
}: {
  mode: ExperienceMode;
  instant: boolean;
  interacting: RefObject<boolean>;
}): ReactElement {
  const size = useThree((s) => s.size);
  const cameraRef = useRef<PerspectiveCameraImpl>(null);
  const easing = useRef(true);
  const shift = useRef({ x: 0, y: 0 });

  const aspect = size.width / size.height;
  const compact = size.width < PORTRAIT_BREAKPOINT || aspect < 1;
  const landingFill = compact ? LANDING_FILL_PORTRAIT : LANDING_FILL;
  const exploreFill = compact ? EXPLORE_FILL_PORTRAIT : EXPLORE_FILL_DESKTOP;
  const distance = fitDistance(mode === "landing" ? landingFill : exploreFill, aspect);
  const targetShiftX = mode === "exploring" && !compact ? -EXPLORE_SHIFT_X_DESKTOP * size.width : 0;
  const targetShiftY = mode === "exploring" && compact ? EXPLORE_SHIFT_Y_PORTRAIT * size.height : 0;

  useEffect(() => {
    easing.current = true;
  }, [mode, distance]);

  useFrame((_, delta) => {
    const camera = cameraRef.current;
    if (camera === null) {
      return;
    }
    const k = instant ? 1 : 1 - Math.exp(-CAMERA_EASE * Math.min(delta, 0.05));

    if (easing.current) {
      const current = camera.position.length();
      const next = current + (distance - current) * k;
      camera.position.setLength(next);
      if (Math.abs(distance - next) < 0.005) {
        easing.current = false;
      }
    }

    const s = shift.current;
    const dx = targetShiftX - s.x;
    const dy = targetShiftY - s.y;
    if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1 || camera.view === null) {
      s.x += dx * k;
      s.y += dy * k;
      camera.setViewOffset(size.width, size.height, s.x, s.y, size.width, size.height);
    }
  });

  return (
    <>
      <PerspectiveCamera
        ref={cameraRef}
        makeDefault
        fov={CAMERA_FOV}
        position={[0, 0.4, 9]}
        near={0.1}
        far={200}
      />
      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.5}
        zoomSpeed={0.6}
        minDistance={MIN_ZOOM_DISTANCE}
        maxDistance={MAX_ZOOM_DISTANCE}
        onStart={() => {
          easing.current = false;
          interacting.current = true;
        }}
        onEnd={() => {
          interacting.current = false;
        }}
      />
    </>
  );
}
