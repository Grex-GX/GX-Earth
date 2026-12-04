import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { HandLandmarker } from "@mediapipe/tasks-vision";

import { resetGestureInput } from "@/lib/gestures/gesture-input";
import type { GestureInput } from "@/lib/gestures/gesture-input";
import { createGestureMachine } from "@/lib/gestures/gesture-machine";
import type { GestureName } from "@/lib/gestures/gesture-machine";
import { selectCurrentTarget } from "@/lib/gestures/selection";

// Keep equal to the pinned package version.
const MEDIAPIPE_VERSION = "1.2.3";
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const UI_THROTTLE_MS = 250;
const SLOW_FRAME_MS = 35;

export type TrackerStatus =
  "off" | "initializing" | "searching" | "calibrating" | "active" | "lost" | "error";

export type TrackerState = {
  status: TrackerStatus;
  gesture: GestureName;
  confidence: number;
  calibration: number;
  error: string | null;
  selections: number;
  physical: boolean;
};

const OFF: TrackerState = {
  status: "off",
  gesture: "none",
  confidence: 0,
  calibration: 0,
  error: null,
  selections: 0,
  physical: false,
};

type Session = {
  stopped: boolean;
  stream: MediaStream | null;
  landmarker: HandLandmarker | null;
  frame: number;
};

export type TrackerHandle = {
  state: TrackerState;
  videoRef: RefObject<HTMLVideoElement | null>;
  start: () => Promise<void>;
  stop: () => void;
};

type LandmarkerOptions = Parameters<typeof HandLandmarker.createFromOptions>[1];

function describeError(name: string): string {
  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Camera permission denied";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "No camera found";
  }
  if (name === "NotReadableError") {
    return "Camera is in use by another app";
  }
  return "Hand tracking could not start";
}

function landmarkerOptions(delegate: "GPU" | "CPU"): LandmarkerOptions {
  return {
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: "VIDEO",
    numHands: 1,
    minHandDetectionConfidence: 0.6,
    minHandPresenceConfidence: 0.6,
    minTrackingConfidence: 0.5,
  };
}

async function createLandmarker(): Promise<HandLandmarker> {
  const vision = await import("@mediapipe/tasks-vision");
  const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
  try {
    return await vision.HandLandmarker.createFromOptions(fileset, landmarkerOptions("GPU"));
  } catch {
    return vision.HandLandmarker.createFromOptions(fileset, landmarkerOptions("CPU"));
  }
}

// Webcam + MediaPipe loop, independent of the Earth renderer. Writes the shared
// gesture input every frame; React state changes only when the readout changes.
export function useHandTracker(input: GestureInput): TrackerHandle {
  const [state, setState] = useState<TrackerState>(OFF);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const session = useRef<Session | null>(null);

  const release = useCallback((): void => {
    const current = session.current;
    session.current = null;
    resetGestureInput(input);
    if (current === null) {
      return;
    }
    current.stopped = true;
    cancelAnimationFrame(current.frame);
    current.stream?.getTracks().forEach((track) => {
      track.stop();
    });
    current.landmarker?.close();
    const video = videoRef.current;
    if (video !== null) {
      video.pause();
      video.srcObject = null;
    }
  }, [input]);

  const stop = useCallback((): void => {
    release();
    setState(OFF);
  }, [release]);

  const start = useCallback(async (): Promise<void> => {
    if (session.current !== null) {
      return;
    }
    const current: Session = { stopped: false, stream: null, landmarker: null, frame: 0 };
    session.current = current;
    setState({ ...OFF, status: "initializing" });
    try {
      if (!("mediaDevices" in navigator)) {
        throw new DOMException("No camera API", "NotFoundError");
      }
      const small = window.innerWidth < 768;
      current.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: "user",
          width: { ideal: small ? 320 : 640 },
          height: { ideal: small ? 240 : 480 },
        },
      });
      const video = videoRef.current;
      if (current.stopped || video === null) {
        current.stream.getTracks().forEach((track) => {
          track.stop();
        });
        return;
      }
      video.srcObject = current.stream;
      await video.play();
      const landmarker = await createLandmarker();
      if (current.stopped) {
        landmarker.close();
        return;
      }
      current.landmarker = landmarker;
      const machine = createGestureMachine();
      let lastVideoTime = -1;
      let lastUi = 0;
      let uiKey = "";
      let slowEma = 0;
      let skip = false;
      let selections = 0;

      const tick = (): void => {
        if (current.stopped) {
          return;
        }
        current.frame = requestAnimationFrame(tick);
        if (video.readyState < 2 || video.currentTime === lastVideoTime) {
          return;
        }
        lastVideoTime = video.currentTime;
        // Adaptive load: on slow devices process every other camera frame.
        skip = slowEma > SLOW_FRAME_MS ? !skip : false;
        if (skip) {
          return;
        }
        const now = performance.now();
        const result = landmarker.detectForVideo(video, now);
        slowEma += (performance.now() - now - slowEma) * 0.1;
        const landmarks = result.landmarks[0];
        const confidence = result.handedness[0]?.[0]?.score ?? 0;
        const out = machine.update(
          landmarks === undefined ? null : { landmarks, confidence },
          now,
          input.physical,
        );
        input.enabled = out.status === "active" || out.status === "lost";
        input.rotateVelocity = out.rotateVelocity;
        input.rotateVerticalVelocity = out.rotateVerticalVelocity;
        input.zoomRate = out.zoomRate;
        if (out.doublePinch) {
          selectCurrentTarget();
          selections += 1;
        }
        const key = `${out.status}:${out.gesture}:${selections}:${String(input.physical)}`;
        if (key !== uiKey || now - lastUi > UI_THROTTLE_MS) {
          uiKey = key;
          lastUi = now;
          setState({
            status: out.status,
            gesture: out.gesture,
            confidence: out.confidence,
            calibration: out.calibration,
            error: null,
            selections,
            physical: input.physical,
          });
        }
      };
      setState({ ...OFF, status: "searching" });
      current.frame = requestAnimationFrame(tick);
    } catch (error) {
      if (current.stopped) {
        return;
      }
      release();
      setState({
        ...OFF,
        status: "error",
        error: describeError(error instanceof DOMException ? error.name : ""),
      });
    }
  }, [input, release]);

  useEffect(() => release, [release]);

  return { state, videoRef, start, stop };
}
