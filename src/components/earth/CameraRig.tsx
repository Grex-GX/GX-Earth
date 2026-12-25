import { OrbitControls, PerspectiveCamera } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { ReactElement, RefObject } from "react";
import { Spherical } from "three";
import type { PerspectiveCamera as PerspectiveCameraImpl } from "three";

import {
  CAMERA_EASE,
  CAMERA_FAR,
  CAMERA_FOV,
  EXPLORE_FILL_DESKTOP,
  EXPLORE_FILL_LANDSCAPE,
  EXPLORE_FILL_PORTRAIT,
  EXPLORE_SHIFT_X_DESKTOP,
  EXPLORE_SHIFT_Y_PORTRAIT,
  LANDING_FILL,
  LANDING_FILL_LANDSCAPE,
  LANDING_FILL_PORTRAIT,
  LANDING_SHIFT_Y_DESKTOP,
  LANDING_SHIFT_Y_PORTRAIT,
  MAX_ZOOM_DISTANCE,
  MIN_ZOOM_DISTANCE,
  effectiveMaxZoomDistance,
  fitDistance,
  viewportKind,
} from "@/lib/earth-config";
import type { ExperienceMode } from "@/lib/earth-config";
import { GESTURE_CONFIG } from "@/lib/gestures/gesture-config";
import { nextGesturePolarAngle, nextZoomDistance } from "@/lib/gestures/gesture-input";
import type { GestureInput } from "@/lib/gestures/gesture-input";

const GESTURE_MIN_POLAR = Math.PI * 0.18;
const GESTURE_MAX_POLAR = Math.PI * 0.82;
const orbit = new Spherical();

// Single stepper for camera framing: eases distance and screen shift per mode.
export function CameraRig({
  mode,
  instant,
  interacting,
  gesture,
}: {
  mode: ExperienceMode;
  instant: boolean;
  interacting: RefObject<boolean>;
  gesture: GestureInput;
}): ReactElement {
  const size = useThree((s) => s.size);
  const cameraRef = useRef<PerspectiveCameraImpl>(null);
  const easing = useRef(true);
  const shift = useRef({ x: 0, y: 0 });
  const physical = useRef(false);
  const physicalUntil = useRef(0);

  const aspect = size.width / size.height;
  const kind = viewportKind(size.width, size.height);
  const landingFill =
    kind === "mobile-landscape"
      ? LANDING_FILL_LANDSCAPE
      : kind === "mobile-portrait"
        ? LANDING_FILL_PORTRAIT
        : LANDING_FILL;
  const exploreFill =
    kind === "mobile-landscape"
      ? EXPLORE_FILL_LANDSCAPE
      : kind === "mobile-portrait"
        ? EXPLORE_FILL_PORTRAIT
        : EXPLORE_FILL_DESKTOP;
  const rawDistance = fitDistance(mode === "landing" ? landingFill : exploreFill, aspect);
  const maxZoom = effectiveMaxZoomDistance(rawDistance);
  const distance = Math.min(maxZoom, Math.max(MIN_ZOOM_DISTANCE, rawDistance));
  const targetShiftX =
    mode === "exploring" && kind === "desktop" ? -EXPLORE_SHIFT_X_DESKTOP * size.width : 0;
  const targetShiftY =
    mode === "exploring" && kind === "mobile-portrait"
      ? EXPLORE_SHIFT_Y_PORTRAIT * size.height
      : mode === "landing" && kind === "desktop"
        ? LANDING_SHIFT_Y_DESKTOP * size.height
        : mode === "landing" && kind === "mobile-portrait"
          ? LANDING_SHIFT_Y_PORTRAIT * size.height
          : 0;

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

    // Gesture velocity is already filtered; a second camera smoother adds lag.
    const dt = Math.min(delta, 0.05);
    const paused = physical.current || performance.now() < physicalUntil.current;
    gesture.physical = gesture.enabled && paused;
    const hasGestureMotion =
      Math.abs(gesture.rotateVelocity) > 0.01 ||
      Math.abs(gesture.rotateVerticalVelocity) > 0.01 ||
      Math.abs(gesture.zoomRate) > 0.01;
    if (gesture.enabled && !paused && hasGestureMotion) {
      easing.current = false;
    }
    let driving = false;
    if (gesture.enabled && !paused && !easing.current) {
      const horizontal = gesture.rotateVelocity * GESTURE_CONFIG.cameraHorizontalGain;
      const vertical = gesture.rotateVerticalVelocity * GESTURE_CONFIG.cameraVerticalGain;
      if (Math.abs(horizontal) > 0.005 || Math.abs(vertical) > 0.005) {
        orbit.setFromVector3(camera.position);
        orbit.theta -= horizontal * dt;
        orbit.phi = nextGesturePolarAngle(
          orbit.phi,
          vertical,
          dt,
          GESTURE_MIN_POLAR,
          GESTURE_MAX_POLAR,
        );
        camera.position.setFromSpherical(orbit);
        camera.lookAt(0, 0, 0);
        driving = true;
      }
      if (Math.abs(gesture.zoomRate) > 0.01) {
        camera.position.setLength(
          nextZoomDistance(
            camera.position.length(),
            gesture.zoomRate,
            dt,
            GESTURE_CONFIG.cameraZoomSpeed,
            MIN_ZOOM_DISTANCE,
            maxZoom,
          ),
        );
        driving = true;
      }
    }
    interacting.current = physical.current || driving;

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
        position={[0, 0.35, 5.2]}
        near={0.1}
        far={CAMERA_FAR}
      />
      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.075}
        rotateSpeed={0.55}
        zoomSpeed={0.72}
        minDistance={MIN_ZOOM_DISTANCE}
        maxDistance={maxZoom}
        minPolarAngle={GESTURE_MIN_POLAR}
        maxPolarAngle={GESTURE_MAX_POLAR}
        onStart={() => {
          easing.current = false;
          physical.current = true;
          interacting.current = true;
        }}
        onEnd={() => {
          physical.current = false;
          physicalUntil.current = performance.now() + GESTURE_CONFIG.physicalResumeMs;
          interacting.current = false;
        }}
      />
    </>
  );
}
