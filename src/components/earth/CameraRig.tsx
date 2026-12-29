import { OrbitControls, PerspectiveCamera } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { ComponentRef, ReactElement, RefObject } from "react";
import { Matrix4, Spherical, Vector3 } from "three";
import type { Group, PerspectiveCamera as PerspectiveCameraImpl } from "three";

import {
  CAMERA_EASE,
  CAMERA_FAR,
  CAMERA_FOV,
  CAMERA_NEAR,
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
  MIN_ZOOM_DISTANCE,
  clampFocusDistance,
  effectiveMaxZoomDistance,
  fitDistance,
  safeMinZoomDistance,
  viewportKind,
} from "@/lib/earth-config";
import type { ExperienceMode } from "@/lib/earth-config";
import { localToLatLng } from "@/lib/geo/coordinates";
import { GESTURE_CONFIG } from "@/lib/gestures/gesture-config";
import { nextGesturePolarAngle, nextZoomDistance } from "@/lib/gestures/gesture-input";
import type { GestureInput } from "@/lib/gestures/gesture-input";

const GESTURE_MIN_POLAR = Math.PI * 0.14;
const GESTURE_MAX_POLAR = Math.PI * 0.86;
const FOCUS_EASE = 4.2;
const FOLLOW_EASE = 8.5;
const orbit = new Spherical();
const targetSpherical = new Spherical();
const scratchWorldPos = new Vector3();
const scratchInvSpin = new Matrix4();
const scratchCamLocal = new Vector3();

export type CameraFocusCommand = {
  entityId: string;
  getLocalPosition: () => readonly [number, number, number] | null;
  mode: "focus" | "follow";
  distance?: number;
  seq: number;
};

// Single stepper for camera framing: eases distance and screen shift per mode,
// plus smooth spherical focus/follow on selected entities with instant user release.
export function CameraRig({
  mode,
  instant,
  interacting,
  gesture,
  spinRef,
  focusCommand,
  getSelectedLocalPosition,
  onFocusRelease,
  cameraAnchorRef,
}: {
  mode: ExperienceMode;
  instant: boolean;
  interacting: RefObject<boolean>;
  gesture: GestureInput;
  spinRef: RefObject<Group | null>;
  focusCommand: CameraFocusCommand | null;
  getSelectedLocalPosition?: (() => readonly [number, number, number] | null) | undefined;
  onFocusRelease: () => void;
  cameraAnchorRef: RefObject<{ lat: number; lng: number }>;
}): ReactElement {
  const size = useThree((s) => s.size);
  const cameraRef = useRef<PerspectiveCameraImpl>(null);
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const easing = useRef(true);
  const shift = useRef({ x: 0, y: 0 });
  const physical = useRef(false);
  const physicalUntil = useRef(0);
  const focusState = useRef<{
    entityId: string;
    getLocalPosition: () => readonly [number, number, number] | null;
    mode: "focus" | "follow";
    distance: number;
  } | null>(null);
  const lastSeqRef = useRef(0);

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
    const controls = controlsRef.current;
    if (controls !== null) {
      controls.minDistance = MIN_ZOOM_DISTANCE;
    }
  }, []);

  useEffect(() => {
    easing.current = true;
    if (mode === "landing") {
      focusState.current = null;
    }
  }, [mode, distance]);

  useEffect(() => {
    if (focusCommand === null) {
      focusState.current = null;
      return;
    }
    if (focusCommand.seq === lastSeqRef.current) {
      return;
    }
    lastSeqRef.current = focusCommand.seq;
    easing.current = false;
    const defaultDist =
      kind === "mobile-portrait" ? 1.82 : kind === "mobile-landscape" ? 1.72 : 1.62;
    const focusDist = focusCommand.distance ?? defaultDist;
    const pos = focusCommand.getLocalPosition();
    const entityRadius = pos === null ? null : Math.hypot(pos[0], pos[1], pos[2]);
    focusState.current = {
      entityId: focusCommand.entityId,
      getLocalPosition: focusCommand.getLocalPosition,
      mode: focusCommand.mode,
      distance: clampFocusDistance(focusDist, entityRadius, maxZoom, MIN_ZOOM_DISTANCE),
    };
    const controls = controlsRef.current;
    if (controls !== null) {
      controls.enableDamping = false;
      controls.update();
      controls.enableDamping = true;
    }
  }, [focusCommand, kind, maxZoom]);

  useFrame((_, delta) => {
    const camera = cameraRef.current;
    if (camera === null) {
      return;
    }
    const dt = Math.min(delta, 0.05);
    const k = instant ? 1 : 1 - Math.exp(-CAMERA_EASE * dt);

    if (easing.current) {
      const current = camera.position.length();
      const next = current + (distance - current) * k;
      camera.position.setLength(next);
      if (Math.abs(distance - next) < 0.005) {
        easing.current = false;
      }
    }

    // Update approximate Earth-fixed lat/lng under camera center for regional fallback queries.
    const spinGroup = spinRef.current;
    if (spinGroup !== null) {
      scratchInvSpin.copy(spinGroup.matrixWorld).invert();
      scratchCamLocal.copy(camera.position).applyMatrix4(scratchInvSpin);
      const centerGeo = localToLatLng(scratchCamLocal.x, scratchCamLocal.y, scratchCamLocal.z);
      cameraAnchorRef.current.lat = centerGeo.latDeg;
      cameraAnchorRef.current.lng = centerGeo.lngDeg;
    }

    // Gesture velocity is already filtered; a second camera smoother adds lag.
    const paused = physical.current || performance.now() < physicalUntil.current;
    gesture.physical = gesture.enabled && paused;
    const hasGestureRotate =
      Math.abs(gesture.rotateVelocity) > 0.01 || Math.abs(gesture.rotateVerticalVelocity) > 0.01;
    const hasGestureMotion = hasGestureRotate || Math.abs(gesture.zoomRate) > 0.01;
    if (gesture.enabled && !paused && hasGestureMotion) {
      easing.current = false;
    }
    if (gesture.enabled && !paused && hasGestureRotate && focusState.current !== null) {
      focusState.current = null;
      onFocusRelease();
    }

    // Smooth spherical focus/follow on tracked entity (aircraft or satellite; respects root tilt & spin yaw).
    const activeFocus = focusState.current;
    const trackedPos =
      activeFocus === null
        ? (getSelectedLocalPosition?.() ?? null)
        : activeFocus.getLocalPosition();
    const trackedRadius =
      trackedPos === null ? null : Math.hypot(trackedPos[0], trackedPos[1], trackedPos[2]);
    const effectiveMinZoom = safeMinZoomDistance(trackedRadius, MIN_ZOOM_DISTANCE);
    const controls = controlsRef.current;
    if (controls !== null && Math.abs(controls.minDistance - effectiveMinZoom) > 1e-4) {
      controls.minDistance = effectiveMinZoom;
    }

    if (activeFocus !== null && !physical.current && spinGroup !== null) {
      const localPos = trackedPos;
      if (localPos === null) {
        focusState.current = null;
        onFocusRelease();
      } else {
        const entityRadius = Math.hypot(localPos[0], localPos[1], localPos[2]);
        const focusMinZoom = safeMinZoomDistance(entityRadius, MIN_ZOOM_DISTANCE);
        scratchWorldPos.set(localPos[0], localPos[1], localPos[2]);
        scratchWorldPos.applyMatrix4(spinGroup.matrixWorld);
        targetSpherical.setFromVector3(scratchWorldPos);
        const targetPhi = Math.max(GESTURE_MIN_POLAR, Math.min(GESTURE_MAX_POLAR, targetSpherical.phi));
        orbit.setFromVector3(camera.position);

        if (gesture.enabled && !paused && Math.abs(gesture.zoomRate) > 0.01) {
          activeFocus.distance = nextZoomDistance(
            activeFocus.distance,
            gesture.zoomRate,
            dt,
            GESTURE_CONFIG.cameraZoomSpeed,
            focusMinZoom,
            maxZoom,
          );
        }
        activeFocus.distance = clampFocusDistance(
          activeFocus.distance,
          entityRadius,
          maxZoom,
          MIN_ZOOM_DISTANCE,
        );

        const lambda = activeFocus.mode === "follow" ? FOLLOW_EASE : FOCUS_EASE;
        const step = instant ? 1 : 1 - Math.exp(-lambda * dt);
        const deltaTheta = Math.atan2(
          Math.sin(targetSpherical.theta - orbit.theta),
          Math.cos(targetSpherical.theta - orbit.theta),
        );
        const deltaPhi = targetPhi - orbit.phi;
        const deltaDist = activeFocus.distance - orbit.radius;

        orbit.theta += deltaTheta * step;
        orbit.phi = Math.max(GESTURE_MIN_POLAR, Math.min(GESTURE_MAX_POLAR, orbit.phi + deltaPhi * step));
        orbit.radius += deltaDist * step;
        camera.position.setFromSpherical(orbit);
        camera.lookAt(0, 0, 0);

        if (
          activeFocus.mode === "focus" &&
          Math.abs(deltaTheta) < 0.004 &&
          Math.abs(deltaPhi) < 0.004 &&
          Math.abs(deltaDist) < 0.008
        ) {
          focusState.current = null;
        }
      }
    }

    let driving = false;
    if (gesture.enabled && !paused && !easing.current && focusState.current === null) {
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
            effectiveMinZoom,
            maxZoom,
          ),
        );
        driving = true;
      }
    }
    interacting.current = physical.current || driving || focusState.current !== null;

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
        near={CAMERA_NEAR}
        far={CAMERA_FAR}
      />
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.075}
        rotateSpeed={0.55}
        zoomSpeed={0.72}
        maxDistance={maxZoom}
        minPolarAngle={GESTURE_MIN_POLAR}
        maxPolarAngle={GESTURE_MAX_POLAR}
        onStart={() => {
          easing.current = false;
          if (focusState.current !== null) {
            focusState.current = null;
            onFocusRelease();
          }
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
