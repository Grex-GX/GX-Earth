import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import type { HandLandmarker } from "@mediapipe/tasks-vision";

import { LANDSCAPE_PHONE_MAX_HEIGHT, PORTRAIT_BREAKPOINT } from "@/lib/earth-config";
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
const MOBILE_MAX_INFER_DIM = 256;
const GPU_DIRECT_MAX_DIM = 480;
const WARMUP_FRAMES = 6;
const MOBILE_REDUCE_HANDS_FRAMES = 12;
const MOBILE_REDUCE_HANDS_MS = 55;
const MOBILE_TRY_CPU_FRAMES = 12;
const MOBILE_TRY_CPU_MS = 90;
const MOBILE_RESTORE_GPU_FRAMES = 10;
const GPU_FALLBACK_ERRORS = 3;
const MAX_CONSECUTIVE_ERRORS = 8;
const VIDEO_READY_TIMEOUT_MS = 7000;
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
  fps: number;
  latencyMs: number;
  delegate: "GPU" | "CPU" | null;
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
  fps: 0,
  latencyMs: 0,
  delegate: null,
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

export function computeInferenceDimensions(
  videoWidth: number,
  videoHeight: number,
  maxDim: number,
): { width: number; height: number; scaled: boolean } {
  const longest = Math.max(videoWidth, videoHeight);
  if (videoWidth <= 0 || videoHeight <= 0 || maxDim <= 0 || longest <= maxDim) {
    return { width: videoWidth, height: videoHeight, scaled: false };
  }
  const ratio = maxDim / longest;
  const width = Math.max(64, Math.round((videoWidth * ratio) / 2) * 2);
  const height = Math.max(64, Math.round((videoHeight * ratio) / 2) * 2);
  return { width, height, scaled: true };
}

export function computeRollingFps(
  timestamps: Array<number>,
  nowMs: number,
  startedAtMs: number,
): number {
  timestamps.push(nowMs);
  while (timestamps.length > 0 && nowMs - (timestamps[0] ?? nowMs) > 1000) {
    timestamps.shift();
  }
  const windowMs = Math.min(1000, Math.max(250, nowMs - startedAtMs));
  return Math.min(120, Math.round((timestamps.length * 1000) / windowMs));
}

export type MobileStepDownDecision = "none" | "reduce-hands" | "try-cpu" | "restore-gpu";

export function decideMobileStepDown(params: {
  mobile: boolean;
  steadyFrames: number;
  steadyMs: number;
  numHands: number;
  delegate: "GPU" | "CPU";
  triedCpu: boolean;
  gpuBenchmarkMs: number | null;
}): MobileStepDownDecision {
  if (!params.mobile) {
    return "none";
  }
  if (
    params.numHands > 1 &&
    params.steadyFrames >= MOBILE_REDUCE_HANDS_FRAMES &&
    params.steadyMs > MOBILE_REDUCE_HANDS_MS
  ) {
    return "reduce-hands";
  }
  if (
    params.numHands === 1 &&
    params.delegate === "GPU" &&
    !params.triedCpu &&
    params.steadyFrames >= MOBILE_TRY_CPU_FRAMES &&
    params.steadyMs > MOBILE_TRY_CPU_MS
  ) {
    return "try-cpu";
  }
  if (
    params.delegate === "CPU" &&
    params.triedCpu &&
    params.gpuBenchmarkMs !== null &&
    params.steadyFrames >= MOBILE_RESTORE_GPU_FRAMES &&
    params.steadyMs >= params.gpuBenchmarkMs
  ) {
    return "restore-gpu";
  }
  return "none";
}

export function getCameraConstraintCandidates(small: boolean): Array<MediaStreamConstraints> {
  return [
    {
      audio: false,
      video: small
        ? {
            facingMode: { ideal: "user" },
            width: { ideal: 320 },
            height: { ideal: 240 },
            frameRate: { ideal: 30 },
          }
        : {
            facingMode: { ideal: "user" },
            width: { ideal: 480 },
            height: { ideal: 360 },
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
  if (context.stage === "video") {
    return "Camera stream did not deliver video frames";
  }
  if (context.stage === "model") {
    if (!context.isOnline) {
      return "Offline: connect once to download hand-tracking model";
    }
    if (errorName === "TypeError" || errorName === "SyntaxError") {
      return "App updated: reload page to activate camera";
    }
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
  if (errorName === "NotFoundError") {
    return "No camera found";
  }
  return "Hand tracking could not start";
}

function isRetryableCameraError(error: unknown): boolean {
  if (error instanceof DOMException) {
    return error.name !== "NotAllowedError" && error.name !== "SecurityError";
  }
  return true;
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

  await video.play().catch(() => undefined);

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
      if (video.paused) {
        void video.play().catch(() => undefined);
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

function landmarkerOptions(
  delegate: "GPU" | "CPU",
  mobile: boolean,
  numHands = 2,
): LandmarkerOptions {
  return {
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: "VIDEO",
    numHands,
    minHandDetectionConfidence: mobile ? 0.5 : 0.55,
    minHandPresenceConfidence: mobile ? 0.45 : 0.5,
    minTrackingConfidence: mobile ? 0.4 : 0.45,
  };
}

type VisionFileset = Awaited<
  ReturnType<(typeof import("@mediapipe/tasks-vision"))["FilesetResolver"]["forVisionTasks"]>
>;

async function createLandmarkerWithDelegate(
  fileset: VisionFileset,
  delegate: "GPU" | "CPU",
  mobile: boolean,
  numHands = 2,
): Promise<HandLandmarker> {
  const vision = await import("@mediapipe/tasks-vision");
  return vision.HandLandmarker.createFromOptions(
    fileset,
    landmarkerOptions(delegate, mobile, numHands),
  );
}

async function createLandmarker(mobile: boolean): Promise<{
  landmarker: HandLandmarker;
  fileset: VisionFileset;
  delegate: "GPU" | "CPU";
}> {
  const vision = await import("@mediapipe/tasks-vision");
  const fileset = await vision.FilesetResolver.forVisionTasks(WASM_URL);
  try {
    return {
      landmarker: await createLandmarkerWithDelegate(fileset, "GPU", mobile, 2),
      fileset,
      delegate: "GPU",
    };
  } catch {
    return {
      landmarker: await createLandmarkerWithDelegate(fileset, "CPU", mobile, 2),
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
      const landscapePhone =
        window.innerHeight <= LANDSCAPE_PHONE_MAX_HEIGHT && window.innerWidth > window.innerHeight;
      const mobile =
        window.matchMedia("(pointer: coarse)").matches ||
        window.innerWidth < PORTRAIT_BREAKPOINT ||
        landscapePhone;
      current.stream = await acquireCameraStream(mobile);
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
      const initialized = await createLandmarker(mobile);
      if (current.stopped) {
        initialized.landmarker.close();
        return;
      }
      let activeLandmarker = initialized.landmarker;
      let activeDelegate = initialized.delegate;
      let activeNumHands = 2;
      let reconfiguring = false;
      let triedCpu = activeDelegate === "CPU";
      let gpuBenchmarkMs: number | null = null;
      current.landmarker = activeLandmarker;
      const dualTracker = createDualHandTracker();
      const machine = createGestureMachine();
      const frameTimestamps: Array<number> = [];
      const trackingStartedAt = performance.now();
      let inferCanvas: HTMLCanvasElement | null = null;
      let inferCtx: CanvasRenderingContext2D | null = null;
      let lastVideoTime = -1;
      let lastDetectTs = 0;
      let lastUi = 0;
      let uiKey = "";
      let warmupCount = 0;
      let steadyFrames = 0;
      let steadyEma = 0;
      let latencyEma = 0;
      let selections = 0;
      let consecutiveErrors = 0;

      const resetTimingWindow = (): void => {
        warmupCount = 0;
        steadyFrames = 0;
        steadyEma = 0;
        latencyEma = 0;
      };

      const applySingleHandMode = (): void => {
        if (reconfiguring || activeNumHands <= 1) {
          return;
        }
        reconfiguring = true;
        activeNumHands = 1;
        void activeLandmarker
          .setOptions({ numHands: 1 })
          .then(() => {
            if (current.stopped) {
              return;
            }
            resetTimingWindow();
            reconfiguring = false;
          })
          .catch(() => {
            if (current.stopped) {
              return;
            }
            reconfiguring = false;
          });
      };

      const switchDelegate = (target: "GPU" | "CPU"): void => {
        if (reconfiguring || activeDelegate === target) {
          return;
        }
        reconfiguring = true;
        if (target === "CPU") {
          triedCpu = true;
        }
        const prev = activeLandmarker;
        prev.close();
        void createLandmarkerWithDelegate(initialized.fileset, target, mobile, activeNumHands)
          .then((nextLandmarker) => {
            if (current.stopped) {
              nextLandmarker.close();
              return;
            }
            activeLandmarker = nextLandmarker;
            activeDelegate = target;
            current.landmarker = nextLandmarker;
            consecutiveErrors = 0;
            resetTimingWindow();
            reconfiguring = false;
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
      };

      const processFrame = (): void => {
        if (current.stopped || reconfiguring) {
          return;
        }
        if (!isVideoFrameReady(video) || video.currentTime === lastVideoTime) {
          return;
        }
        lastVideoTime = video.currentTime;
        const rawNow = performance.now();
        const detectTs = rawNow > lastDetectTs ? rawNow : lastDetectTs + 1;
        lastDetectTs = detectTs;

        // Keep zero-copy <video> path on mobile GPU for <= 480px streams.
        // Only downscale via 2D canvas on CPU delegate or when video exceeds 480px.
        let source: HTMLVideoElement | HTMLCanvasElement = video;
        const shouldDownscale =
          mobile &&
          (activeDelegate === "CPU" ||
            Math.max(video.videoWidth, video.videoHeight) > GPU_DIRECT_MAX_DIM);
        if (shouldDownscale) {
          const dims = computeInferenceDimensions(
            video.videoWidth,
            video.videoHeight,
            MOBILE_MAX_INFER_DIM,
          );
          if (dims.scaled) {
            if (inferCanvas === null) {
              inferCanvas = document.createElement("canvas");
              inferCtx = inferCanvas.getContext("2d", { alpha: false, desynchronized: true });
            }
            if (inferCanvas.width !== dims.width || inferCanvas.height !== dims.height) {
              inferCanvas.width = dims.width;
              inferCanvas.height = dims.height;
            }
            if (inferCtx !== null) {
              inferCtx.drawImage(video, 0, 0, dims.width, dims.height);
              source = inferCanvas;
            }
          }
        }

        const detections: Array<RawHandDetection> = [];
        try {
          const result = activeLandmarker.detectForVideo(source, detectTs);
          const inferMs = performance.now() - rawNow;
          consecutiveErrors = 0;

          if (warmupCount < WARMUP_FRAMES) {
            warmupCount += 1;
          } else {
            steadyEma = steadyFrames === 0 ? inferMs : steadyEma + (inferMs - steadyEma) * 0.16;
            steadyFrames += 1;
          }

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

          const stepDown = decideMobileStepDown({
            mobile,
            steadyFrames,
            steadyMs: steadyEma,
            numHands: activeNumHands,
            delegate: activeDelegate,
            triedCpu,
            gpuBenchmarkMs,
          });
          if (stepDown === "reduce-hands") {
            applySingleHandMode();
            return;
          }
          if (stepDown === "try-cpu") {
            gpuBenchmarkMs = steadyEma;
            switchDelegate("CPU");
            return;
          }
          if (stepDown === "restore-gpu") {
            switchDelegate("GPU");
            return;
          }
        } catch {
          consecutiveErrors += 1;
          if (activeDelegate === "GPU" && consecutiveErrors >= GPU_FALLBACK_ERRORS) {
            switchDelegate("CPU");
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
        let measuredLatencyMs: number;
        if (warmupCount < WARMUP_FRAMES) {
          measuredLatencyMs = Math.round(pipelineMs);
        } else {
          latencyEma = latencyEma === 0 ? pipelineMs : latencyEma + (pipelineMs - latencyEma) * 0.2;
          measuredLatencyMs = Math.round(latencyEma);
        }
        const measuredFps = computeRollingFps(frameTimestamps, detectTs, trackingStartedAt);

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

        const key = `${out.status}:${out.gesture}:${dual.handCount}:${String(dual.leftDetected)}:${String(dual.rightDetected)}:${String(dual.primarySide)}:${activeDelegate}:${selections}:${String(input.physical)}`;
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
            fps: measuredFps,
            latencyMs: measuredLatencyMs,
            delegate: activeDelegate,
            error: null,
            selections,
            physical: input.physical,
          });
        }
      };

      setState({ ...OFF, status: "searching", delegate: activeDelegate });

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
        error: describeTrackerError(error instanceof Error ? error.name : "", {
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
