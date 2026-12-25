import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { HandLandmarker } from "@mediapipe/tasks-vision";

import { createDualHandTracker } from "@/lib/gestures/dual-hand-tracker";
import type { HandSide, RawHandDetection } from "@/lib/gestures/dual-hand-tracker";
import { resetGestureInput } from "@/lib/gestures/gesture-input";
import type { GestureInput } from "@/lib/gestures/gesture-input";
import { createGestureMachine } from "@/lib/gestures/gesture-machine";
import type { GestureName } from "@/lib/gestures/gesture-machine";
import { normalizeLandmarksAspect } from "@/lib/gestures/hand-metrics";
import type { SkeletonFrame } from "@/lib/gestures/hand-skeleton";
import { selectCurrentTarget } from "@/lib/gestures/selection";

// Keep equal to the pinned package version.
const MEDIAPIPE_VERSION = "1.2.3";
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const UI_THROTTLE_MS = 160;
const SLOW_FRAME_MS = 35;
const GPU_FALLBACK_ERRORS = 3;
const MAX_CONSECUTIVE_ERRORS = 8;
const VIDEO_READY_TIMEOUT_MS = 4500;
const VIDEO_READY_POLL_MS = 100;

export type TrackerStatus =
  | "off"
  | "initializing"
  | "searching"
  | "calibrating"
  | "active"
  | "lost"
  | "error";

export type TrackerState = {
  status: TrackerStatus;
  gesture: GestureName;
  confidence: number;
  calibration: number;
  handCount: number;
  leftDetected: boolean;
  rightDetected: boolean;
  primarySide: HandSide | null;
  latencyMs: number;
  error: string | null;
  selections: number;
  physical: boolean;
};

const OFF: TrackerState = {
  status: "off",
  gesture: "none",
  confidence: 0,
  calibration: 0,
  handCount: 0,
  leftDetected: false,
  rightDetected: false,
  primarySide: null,
  latencyMs: 0,
  error: null,
  selections: 0,
  physical: false,
};

const EMPTY_SKELETON: SkeletonFrame = {
  hands: [],
  status: "off",
  gesture: "none",
  confidence: 0,
  calibration: 0,
  physical: false,
  videoWidth: 0,
  videoHeight: 0,
  latencyMs: 0,
  updatedAt: 0,
};

type Session = {
  stopped: boolean;
  stream: MediaStream | null;
  landmarker: HandLandmarker | null;
  rafId: number;
  rvfcId: number | null;
  cleanupTracks: Array<() => void>;
};

export type TrackerHandle = {
  state: TrackerState;
  videoRef: RefObject<HTMLVideoElement | null>;
  skeletonRef: RefObject<SkeletonFrame>;
  onSkeletonFrame: (listener: ((frame: SkeletonFrame) => void) | null) => void;
  start: () => Promise<void>;
  stop: () => void;
};

type LandmarkerOptions = Parameters<typeof HandLandmarker.createFromOptions>[1];

export type TrackerErrorContext = {
  isSecureContext: boolean;
  isOnline: boolean;
  stage: "camera" | "video" | "model";
};

export function getCameraConstraintCandidates(small: boolean): Array<MediaStreamConstraints> {
  return [
    {
      audio: false,
      video: {
        facingMode: { ideal: "user" },
        width: { ideal: small ? 320 : 480 },
        height: { ideal: small ? 240 : 360 },
        frameRate: { ideal: 30, max: 60 },
      },
    },
    {
      audio: false,
      video: { facingMode: "user" },
    },
    {
      audio: false,
      video: true,
    },
  ];
}

export function describeTrackerError(errorName: string, context: TrackerErrorContext): string {
  if (!context.isSecureContext) {
    return "Camera requires HTTPS (secure connection)";
  }
  if (errorName === "NotAllowedError" || errorName === "SecurityError") {
    return "Camera permission denied";
  }
  if (errorName === "NotReadableError") {
    return "Camera is in use by another app";
  }
  if (errorName === "OverconstrainedError") {
    return "Camera settings are not supported on this device";
  }
  if (context.stage === "video") {
    return "Camera stream did not deliver video frames";
  }
  if (context.stage === "model" && !context.isOnline) {
    return "Offline: connect once to download hand-tracking model";
  }
  if (errorName === "NotFoundError") {
    return "No camera found";
  }
  return "Hand tracking could not start";
}

function isRetryableCameraError(error: unknown): boolean {
  if (!(error instanceof DOMException)) {
    return false;
  }
  return error.name === "OverconstrainedError" || error.name === "NotFoundError";
}

async function acquireCameraStream(small: boolean): Promise<MediaStream> {
  const candidates = getCameraConstraintCandidates(small);
  let lastError: unknown = new DOMException("No camera found", "NotFoundError");
  for (const constraints of candidates) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (error) {
      if (!isRetryableCameraError(error)) {
        throw error;
      }
      lastError = error;
    }
  }
  throw lastError;
}

function isVideoFrameReady(video: HTMLVideoElement): boolean {
  return video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0;
}

async function waitForVideoReady(video: HTMLVideoElement, stream: MediaStream): Promise<void> {
  video.muted = true;
  video.autoplay = true;
  video.playsInline = true;
  video.setAttribute("muted", "");
  video.setAttribute("autoplay", "");
  video.setAttribute("playsinline", "");
  video.srcObject = stream;

  await video.play().catch((error: unknown) => {
    if (error instanceof DOMException && error.name === "AbortError") {
      return;
    }
    throw error;
  });

  if (isVideoFrameReady(video)) {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let timerId = 0;
    let pollId = 0;

    const cleanup = (): void => {
      window.clearTimeout(timerId);
      window.clearInterval(pollId);
      video.removeEventListener("loadedmetadata", check);
      video.removeEventListener("loadeddata", check);
      video.removeEventListener("canplay", check);
    };

    const check = (): void => {
      if (settled) {
        return;
      }
      if (isVideoFrameReady(video)) {
        settled = true;
        cleanup();
        resolve();
      }
    };

    timerId = window.setTimeout(() => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(new DOMException("Camera video frame timeout", "TimeoutError"));
    }, VIDEO_READY_TIMEOUT_MS);

    pollId = window.setInterval(check, VIDEO_READY_POLL_MS);
    video.addEventListener("loadedmetadata", check);
    video.addEventListener("loadeddata", check);
    video.addEventListener("canplay", check);
    check();
  });
}

function landmarkerOptions(delegate: "GPU" | "CPU"): LandmarkerOptions {
  return {
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: "VIDEO",
    numHands: 2,
    minHandDetectionConfidence: 0.55,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.45,
  };
}

type VisionFileset = Awaited<
  ReturnType<(typeof import("@mediapipe/tasks-vision"))["FilesetResolver"]["forVisionTasks"]>
>;

async function createLandmarkerWithDelegate(
  fileset: VisionFileset,
  delegate: "GPU" | "CPU",
): Promise<HandLandmarker> {
  const vision = await import("@mediapipe/tasks-vision");
  return vision.HandLandmarker.createFromOptions(fileset, landmarkerOptions(delegate));
}

async function createLandmarker(): Promise<{
  landmarker: HandLandmarker;
  fileset: VisionFileset;
  delegate: "GPU" | "CPU";
}> {
  const vision = await import("@mediapipe/tasks-vision");
  const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
  try {
    return {
      landmarker: await createLandmarkerWithDelegate(fileset, "GPU"),
      fileset,
      delegate: "GPU",
    };
  } catch {
    return {
      landmarker: await createLandmarkerWithDelegate(fileset, "CPU"),
      fileset,
      delegate: "CPU",
    };
  }
}

// Webcam + dual-hand MediaPipe loop, independent of the Earth renderer. Uses
// requestVideoFrameCallback when supported for lowest frame-acquisition lag, keeps
// raw video offscreen, and publishes landmarks directly to the digital canvas.
export function useHandTracker(input: GestureInput): TrackerHandle {
  const [state, setState] = useState<TrackerState>(OFF);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const session = useRef<Session | null>(null);
  const skeletonRef = useRef<SkeletonFrame>({ ...EMPTY_SKELETON });
  const skeletonListener = useRef<((frame: SkeletonFrame) => void) | null>(null);

  const publishSkeleton = useCallback((next: SkeletonFrame): void => {
    skeletonRef.current = next;
    skeletonListener.current?.(next);
  }, []);

  const onSkeletonFrame = useCallback(
    (listener: ((frame: SkeletonFrame) => void) | null): void => {
      skeletonListener.current = listener;
    },
    [],
  );

  const release = useCallback((): void => {
    const current = session.current;
    session.current = null;
    resetGestureInput(input);
    publishSkeleton({ ...EMPTY_SKELETON });
    if (current === null) {
      return;
    }
    current.stopped = true;
    cancelAnimationFrame(current.rafId);
    const video = videoRef.current;
    if (
      video !== null &&
      current.rvfcId !== null &&
      typeof video.cancelVideoFrameCallback === "function"
    ) {
      video.cancelVideoFrameCallback(current.rvfcId);
    }
    current.cleanupTracks.forEach((cleanup) => {
      cleanup();
    });
    current.stream?.getTracks().forEach((track) => {
      track.stop();
    });
    current.landmarker?.close();
    if (video !== null) {
      video.pause();
      video.srcObject = null;
    }
  }, [input, publishSkeleton]);

  const stop = useCallback((): void => {
    release();
    setState(OFF);
  }, [release]);

  const start = useCallback(async (): Promise<void> => {
    if (session.current !== null) {
      return;
    }
    const current: Session = {
      stopped: false,
      stream: null,
      landmarker: null,
      rafId: 0,
      rvfcId: null,
      cleanupTracks: [],
    };
    session.current = current;
    setState({ ...OFF, status: "initializing" });
    let stage: "camera" | "video" | "model" = "camera";
    try {
      if (!window.isSecureContext) {
        throw new DOMException("Insecure context", "SecurityError");
      }
      if (!("mediaDevices" in navigator) || typeof navigator.mediaDevices.getUserMedia !== "function") {
        throw new DOMException("No camera API", "NotFoundError");
      }
      const small = window.innerWidth < 768;
      current.stream = await acquireCameraStream(small);
      const video = videoRef.current;
      if (current.stopped || video === null) {
        current.stream.getTracks().forEach((track) => {
          track.stop();
        });
        return;
      }
      for (const track of current.stream.getVideoTracks()) {
        const handleEnded = (): void => {
          if (current.stopped) {
            return;
          }
          release();
          setState({
            ...OFF,
            status: "error",
            error: "Camera stream interrupted",
          });
        };
        track.addEventListener("ended", handleEnded);
        current.cleanupTracks.push(() => {
          track.removeEventListener("ended", handleEnded);
        });
      }
      stage = "video";
      await waitForVideoReady(video, current.stream);
      if (current.stopped) {
        return;
      }
      stage = "model";
      const initialized = await createLandmarker();
      if (current.stopped) {
        initialized.landmarker.close();
        return;
      }
      let activeLandmarker = initialized.landmarker;
      let activeDelegate = initialized.delegate;
      let fallingBackToCpu = false;
      current.landmarker = activeLandmarker;
      const dualTracker = createDualHandTracker();
      const machine = createGestureMachine();
      let lastVideoTime = -1;
      let lastDetectTs = 0;
      let lastUi = 0;
      let uiKey = "";
      let slowEma = 0;
      let latencyEma = 0;
      let skip = false;
      let selections = 0;
      let consecutiveErrors = 0;

      const processFrame = (): void => {
        if (current.stopped || fallingBackToCpu) {
          return;
        }
        if (!isVideoFrameReady(video) || video.currentTime === lastVideoTime) {
          return;
        }
        lastVideoTime = video.currentTime;
        // Adaptive load: only skip alternate frames on genuinely slow devices.
        skip = slowEma > SLOW_FRAME_MS ? !skip : false;
        if (skip) {
          return;
        }
        const rawNow = performance.now();
        const detectTs = rawNow > lastDetectTs ? rawNow : lastDetectTs + 1;
        lastDetectTs = detectTs;

        const detections: Array<RawHandDetection> = [];
        try {
          const result = activeLandmarker.detectForVideo(video, detectTs);
          const inferMs = performance.now() - rawNow;
          slowEma += (inferMs - slowEma) * 0.12;
          consecutiveErrors = 0;

          for (let i = 0; i < result.landmarks.length; i += 1) {
            const lm = result.landmarks[i];
            const cat = result.handedness[i]?.[0];
            if (lm !== undefined && lm.length >= 21) {
              detections.push({
                landmarks: lm,
                handedness: cat?.categoryName ?? cat?.displayName ?? "",
                confidence: cat?.score ?? 0,
              });
            }
          }
        } catch {
          consecutiveErrors += 1;
          // On some Android WebGL drivers, MediaPipe GPU delegate can fail after starting.
          // Automatically fall back once to CPU before surfacing an error.
          if (activeDelegate === "GPU" && consecutiveErrors >= GPU_FALLBACK_ERRORS) {
            fallingBackToCpu = true;
            const prev = activeLandmarker;
            prev.close();
            void createLandmarkerWithDelegate(initialized.fileset, "CPU")
              .then((cpuLandmarker) => {
                if (current.stopped) {
                  cpuLandmarker.close();
                  return;
                }
                activeLandmarker = cpuLandmarker;
                activeDelegate = "CPU";
                current.landmarker = cpuLandmarker;
                consecutiveErrors = 0;
                fallingBackToCpu = false;
              })
              .catch(() => {
                if (current.stopped) {
                  return;
                }
                release();
                setState({
                  ...OFF,
                  status: "error",
                  error: "Hand tracking stopped unexpectedly",
                });
              });
            return;
          }
          if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
            release();
            setState({
              ...OFF,
              status: "error",
              error: "Hand tracking stopped unexpectedly",
            });
          }
          return;
        }

        const dual = dualTracker.update(detections, detectTs);
        const metricFrame =
          dual.primaryRawFrame === null
            ? null
            : {
                landmarks: normalizeLandmarksAspect(
                  dual.primaryRawFrame.landmarks,
                  video.videoWidth,
                  video.videoHeight,
                ),
                confidence: dual.primaryRawFrame.confidence,
              };
        const out = machine.update(metricFrame, detectTs, input.physical);
        input.enabled = out.status === "active" || out.status === "lost";
        input.rotateVelocity = out.rotateVelocity;
        input.rotateVerticalVelocity = out.rotateVerticalVelocity;
        input.zoomRate = out.zoomRate;
        if (out.doublePinch) {
          selectCurrentTarget();
          selections += 1;
        }

        const pipelineMs = performance.now() - rawNow;
        latencyEma = latencyEma === 0 ? pipelineMs : latencyEma + (pipelineMs - latencyEma) * 0.2;
        const measuredLatencyMs = Math.round(latencyEma);

        publishSkeleton({
          hands: dual.hands.map((hand) => ({
            side: hand.side,
            role: hand.role,
            landmarks: hand.landmarks,
            confidence: hand.confidence,
          })),
          status: out.status,
          gesture: out.gesture,
          confidence: out.confidence,
          calibration: out.calibration,
          physical: input.physical,
          videoWidth: video.videoWidth,
          videoHeight: video.videoHeight,
          latencyMs: measuredLatencyMs,
          updatedAt: detectTs,
        });

        const key = `${out.status}:${out.gesture}:${dual.handCount}:${String(dual.leftDetected)}:${String(dual.rightDetected)}:${String(dual.primarySide)}:${selections}:${String(input.physical)}`;
        if (key !== uiKey || detectTs - lastUi > UI_THROTTLE_MS) {
          uiKey = key;
          lastUi = detectTs;
          setState({
            status: out.status,
            gesture: out.gesture,
            confidence: out.confidence,
            calibration: out.calibration,
            handCount: dual.handCount,
            leftDetected: dual.leftDetected,
            rightDetected: dual.rightDetected,
            primarySide: dual.primarySide,
            latencyMs: measuredLatencyMs,
            error: null,
            selections,
            physical: input.physical,
          });
        }
      };

      setState({ ...OFF, status: "searching" });

      if (typeof video.requestVideoFrameCallback === "function") {
        const onVideoFrame = (): void => {
          if (current.stopped) {
            return;
          }
          current.rvfcId = video.requestVideoFrameCallback(onVideoFrame);
          processFrame();
        };
        current.rvfcId = video.requestVideoFrameCallback(onVideoFrame);
      } else {
        const tick = (): void => {
          if (current.stopped) {
            return;
          }
          current.rafId = requestAnimationFrame(tick);
          processFrame();
        };
        current.rafId = requestAnimationFrame(tick);
      }
    } catch (error) {
      if (current.stopped) {
        return;
      }
      release();
      setState({
        ...OFF,
        status: "error",
        error: describeTrackerError(error instanceof DOMException ? error.name : "", {
          isSecureContext: window.isSecureContext,
          isOnline: navigator.onLine,
          stage,
        }),
      });
    }
  }, [input, publishSkeleton, release]);

  useEffect(() => {
    const handlePageHide = (): void => {
      release();
    };
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      window.removeEventListener("pagehide", handlePageHide);
      release();
    };
  }, [release]);

  return { state, videoRef, skeletonRef, onSkeletonFrame, start, stop };
}
