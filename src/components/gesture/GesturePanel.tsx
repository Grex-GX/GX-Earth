import { ChevronDown, ChevronUp, Hand } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

import type { GestureInput } from "@/lib/gestures/gesture-input";
import type { GestureName } from "@/lib/gestures/gesture-machine";
import { drawHandSkeleton } from "@/lib/gestures/hand-skeleton";
import type { SkeletonFrame } from "@/lib/gestures/hand-skeleton";
import { useHandTracker } from "./useHandTracker";
import type { TrackerState } from "./useHandTracker";

const STATUS_LABEL: Record<TrackerState["status"], string> = {
  off: "Sensor offline",
  initializing: "Initializing",
  searching: "Awaiting hands",
  calibrating: "Calibrating",
  active: "Tracking active",
  lost: "Hands lost",
  error: "Sensor error",
};

const GESTURE_LABEL: Record<GestureName, string> = {
  none: "Neutral",
  "zoom-in": "Open · zoom in",
  "zoom-out": "C-shape · zoom out",
  pinch: "Pinch · rotate",
  swipe: "Swipe · rotate",
};

function ledClass(state: TrackerState): string {
  if (state.status === "off") {
    return "bg-muted-foreground/50";
  }
  if (state.status === "error") {
    return "bg-destructive";
  }
  if (state.status === "active") {
    return "bg-hud shadow-glow";
  }
  return "bg-electric animate-pulse motion-reduce:animate-none";
}

function hint(state: TrackerState): string {
  if (state.status === "error") {
    return state.error ?? "Camera error";
  }
  if (state.status === "searching") {
    return "Show 1 or 2 hands · raw video hidden";
  }
  if (state.status === "calibrating") {
    return `Calibrating · ${Math.round(state.calibration * 100)}%`;
  }
  if (state.status === "lost") {
    return "Show hands to resume";
  }
  if (state.status === "active") {
    return state.physical ? "Physical control · paused" : GESTURE_LABEL[state.gesture];
  }
  if (state.status === "initializing") {
    return "Requesting camera permission";
  }
  return "Digital skeleton only · local processing";
}

function compactPillLabel(state: TrackerState): string {
  if (state.status === "active") {
    const prefix = state.handCount > 1 ? `${state.handCount}H · ` : "";
    return state.gesture === "none" ? `${prefix}Tracking` : `${prefix}${GESTURE_LABEL[state.gesture]}`;
  }
  if (state.status === "calibrating") {
    return `Calibrating ${Math.round(state.calibration * 100)}%`;
  }
  if (state.status === "searching") {
    return "Awaiting";
  }
  if (state.status === "error") {
    return "Sensor error";
  }
  return "Gestures";
}

function HandBadge({
  label,
  detected,
  primary,
}: {
  label: string;
  detected: boolean;
  primary: boolean;
}): ReactElement {
  return (
    <span
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-sm border px-1.5 font-mono text-[0.6rem] transition-colors ${
        detected
          ? primary
            ? "border-hud bg-hud/20 text-foreground shadow-[0_0_8px_rgba(0,200,255,0.4)]"
            : "border-hud/60 bg-hud/10 text-hud"
          : "border-hud/15 bg-space/40 text-muted-foreground/45"
      }`}
    >
      {label}
    </span>
  );
}

// Discreet, collapsible Digital Hand Interface. Video is processed purely offscreen;
// only the holographic cyan/electric-blue 21-landmark skeletons are displayed.
export function GesturePanel({
  input,
  onOpenChange,
}: {
  input: GestureInput;
  onOpenChange?: (open: boolean) => void;
}): ReactElement {
  const { state, videoRef, skeletonRef, onSkeletonFrame, start, stop } = useHandTracker(input);
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const running = state.status !== "off" && state.status !== "error";

  const toggleOpen = useCallback((): void => {
    setOpen((prev) => !prev);
  }, []);

  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (state.selections <= 0) {
      return () => {};
    }
    setFlash(true);
    const id = window.setTimeout(() => {
      setFlash(false);
    }, 450);
    return () => {
      window.clearTimeout(id);
    };
  }, [state.selections]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null || !open || !running) {
      onSkeletonFrame(null);
      if (canvas !== null) {
        const ctx = canvas.getContext("2d");
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }
      return () => {};
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const render = (frame: SkeletonFrame): void => {
      const ctx = canvas.getContext("2d");
      if (ctx === null) {
        return;
      }
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.round(rect.width * dpr);
      const targetH = Math.round(rect.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.save();
      ctx.scale(dpr, dpr);
      drawHandSkeleton(ctx, rect.width, rect.height, frame, performance.now(), reducedMotion);
      ctx.restore();
    };

    onSkeletonFrame(render);
    render(skeletonRef.current);

    const observer = new ResizeObserver(() => {
      render(skeletonRef.current);
    });
    observer.observe(canvas);
    return () => {
      onSkeletonFrame(null);
      observer.disconnect();
    };
  }, [open, running, onSkeletonFrame, skeletonRef]);

  return (
    <div className="pointer-events-auto flex flex-col items-end gap-2">
      {/* Internal offscreen video capture for MediaPipe; never rendered visibly */}
      <video
        ref={videoRef}
        muted
        playsInline
        aria-hidden="true"
        tabIndex={-1}
        className="pointer-events-none fixed -left-[9999px] top-0 size-px opacity-0"
      />

      <button
        type="button"
        aria-expanded={open}
        aria-controls="gesture-panel"
        onClick={toggleOpen}
        className={`hud-label hud-panel flex h-8 items-center gap-2 rounded-sm px-2.5 text-foreground transition-colors hover:border-hud/60 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud ${flash ? "shadow-glow ring-1 ring-hud" : ""}`}
      >
        <span
          data-testid="gesture-led"
          data-status={state.status}
          className={`size-1.5 shrink-0 rounded-full ${ledClass(state)}`}
        />
        <Hand className="size-3.5 text-hud" />
        <span className="max-w-32 truncate">{compactPillLabel(state)}</span>
        {open ? (
          <ChevronUp className="size-3 text-muted-foreground" />
        ) : (
          <ChevronDown className="size-3 text-muted-foreground" />
        )}
      </button>

      <section
        id="gesture-panel"
        aria-label="Digital hand tracking"
        className={`hud-panel w-60 rounded-sm p-2.5 transition-shadow landscape-phone:max-h-[calc(100dvh-3.75rem)] landscape-phone:w-52 landscape-phone:overflow-y-auto landscape-phone:p-2 ${open ? "block" : "hidden"} ${flash ? "shadow-glow ring-1 ring-hud" : ""}`}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="hud-label text-hud" role="status">
            {STATUS_LABEL[state.status]}
          </p>
          <span className="font-mono text-[0.62rem] text-muted-foreground">
            {running
              ? `${Math.round(state.confidence * 100)}%${state.latencyMs > 0 ? ` · ${state.latencyMs}ms` : ""}`
              : "OFF"}
          </span>
        </div>

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <HandBadge label="L" detected={state.leftDetected} primary={state.primarySide === "left"} />
            <HandBadge
              label="R"
              detected={state.rightDetected}
              primary={state.primarySide === "right"}
            />
            <span className="font-mono text-[0.62rem] text-muted-foreground">
              {state.handCount}/2
            </span>
          </div>
          <span className="truncate font-mono text-[0.6rem] uppercase tracking-wider text-foreground/85">
            {state.status === "active" ? GESTURE_LABEL[state.gesture] : "Standby"}
          </span>
        </div>

        <p className="mt-1 min-h-4 text-[0.66rem] leading-4 text-muted-foreground">{hint(state)}</p>

        {/* Dedicated dark holographic skeleton viewport (zero raw webcam feed) */}
        <div
          data-testid="digital-hand-viewport"
          className={`relative mt-1.5 h-32 overflow-hidden rounded-sm border border-hud/30 bg-[radial-gradient(circle_at_center,rgba(0,42,84,0.34),rgba(2,6,15,0.96))] landscape-phone:h-22 ${running ? "block" : "hidden"}`}
        >
          <canvas
            ref={canvasRef}
            aria-label="Digital dual-hand skeleton visualizer"
            className="pointer-events-none absolute inset-0 size-full bg-transparent"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1.5 top-1 font-mono text-[0.52rem] tracking-widest text-hud/45"
          >
            MOCAP // 21-PT
          </span>
          {running && state.handCount === 0 ? (
            <span className="pointer-events-none absolute inset-x-0 bottom-1.5 text-center font-mono text-[0.56rem] tracking-widest text-hud/60">
              AWAITING HAND SIGNAL
            </span>
          ) : null}
        </div>

        {running ? (
          <div className="mt-2 h-0.5 w-full overflow-hidden bg-hud/15">
            <div
              className="h-full bg-hud transition-[width] duration-150"
              style={{ width: `${Math.round(state.confidence * 100)}%` }}
            />
          </div>
        ) : null}

        <button
          type="button"
          onClick={() => {
            if (running) {
              stop();
            } else {
              void start();
            }
          }}
          className="hud-label mt-2.5 flex h-8 w-full items-center justify-center border border-hud/45 text-foreground transition-colors hover:border-hud hover:bg-hud/10 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud"
        >
          {running ? "Stop tracking" : "Activate camera"}
        </button>

        <details className="mt-2 border-t border-hud/20 pt-1.5">
          <summary className="hud-label cursor-pointer py-0.5 text-foreground/90 focus-visible:outline-2 focus-visible:outline-hud">
            Gesture guide
          </summary>
          <ul aria-label="Gesture controls" className="mt-1.5 space-y-1">
            <li className="flex justify-between gap-2 text-[0.62rem] leading-3.5">
              <span className="text-muted-foreground">Open hand</span>
              <span className="text-right text-foreground">Zoom in</span>
            </li>
            <li className="flex justify-between gap-2 text-[0.62rem] leading-3.5">
              <span className="text-muted-foreground">C-shape</span>
              <span className="text-right text-foreground">Zoom out</span>
            </li>
            <li className="flex justify-between gap-2 text-[0.62rem] leading-3.5">
              <span className="text-muted-foreground">Pinch + move</span>
              <span className="text-right text-foreground">Rotate slowly</span>
            </li>
            <li className="flex justify-between gap-2 text-[0.62rem] leading-3.5">
              <span className="text-muted-foreground">Fast swipe</span>
              <span className="text-right text-foreground">Rotate quickly</span>
            </li>
            <li className="flex justify-between gap-2 text-[0.62rem] leading-3.5">
              <span className="text-muted-foreground">Fist</span>
              <span className="text-right text-foreground">Neutral</span>
            </li>
          </ul>
        </details>
      </section>
    </div>
  );
}
