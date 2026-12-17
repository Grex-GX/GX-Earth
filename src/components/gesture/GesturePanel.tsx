import { ChevronDown, ChevronUp, Hand } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

import type { GestureInput } from "@/lib/gestures/gesture-input";
import type { GestureName } from "@/lib/gestures/gesture-machine";
import { createHandIsolator } from "@/lib/gestures/hand-isolation";
import {
  HAND_SKELETON_STYLE,
  drawHandSkeleton,
  drawHolographicBackdrop,
} from "@/lib/gestures/hand-skeleton";
import type { SkeletonFrame } from "@/lib/gestures/hand-skeleton";
import { useHandTracker } from "./useHandTracker";
import type { TrackerState } from "./useHandTracker";

type DisplayMode = "isolated" | "skeleton";

const STATUS_LABEL: Record<TrackerState["status"], string> = {
  off: "Camera off",
  initializing: "Initializing",
  searching: "Awaiting hands",
  calibrating: "Calibrating",
  active: "Tracking active",
  lost: "Hands lost",
  error: "Camera error",
};

const GESTURE_LABEL: Record<GestureName, string> = {
  none: "Neutral",
  "zoom-in": "Zoom in",
  "zoom-out": "Zoom out",
  pinch: "Pinch rotate",
  swipe: "Swipe rotate",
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
    return "Show 1 or 2 hands · background hidden";
  }
  if (state.status === "calibrating") {
    return `Hold steady · ${Math.round(state.calibration * 100)}%`;
  }
  if (state.status === "lost") {
    return "Show hands to resume";
  }
  if (state.status === "active") {
    return state.physical ? "Manual control · paused" : GESTURE_LABEL[state.gesture];
  }
  if (state.status === "initializing") {
    return "Requesting camera permission";
  }
  return "Isolated hand + cyan skeleton · local only";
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
    return "Camera error";
  }
  return "Hand tracking";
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
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full border px-1.5 font-mono text-[0.6rem] transition-colors ${
        detected
          ? primary
            ? "border-hud bg-hud/20 text-foreground shadow-[0_0_10px_rgba(0,200,255,0.4)]"
            : "border-hud/55 bg-hud/10 text-hud"
          : "border-hud/15 bg-space/40 text-muted-foreground/45"
      }`}
    >
      {label}
    </span>
  );
}

// Premium Liquid-Glass Hand Tracking interface. Raw webcam video is strictly hidden offscreen;
// the viewport renders only the isolated real hand(s) with the uniform cyan digital skeleton.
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
  const [displayMode, setDisplayMode] = useState<DisplayMode>("isolated");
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

    const isolator = createHandIsolator();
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
      const now = performance.now();
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, rect.width, rect.height);

      drawHolographicBackdrop(
        ctx,
        rect.width,
        rect.height,
        true,
        frame.hands.length > 0,
        now,
        reducedMotion,
      );

      if (displayMode === "isolated" && frame.hands.length > 0) {
        isolator.drawIsolatedHands(
          ctx,
          rect.width,
          rect.height,
          dpr,
          videoRef.current,
          frame.hands,
          "contain",
        );
      }

      drawHandSkeleton(ctx, rect.width, rect.height, frame, now, reducedMotion, HAND_SKELETON_STYLE, {
        clear: false,
        showBackdrop: false,
      });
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
      isolator.dispose();
    };
  }, [open, running, displayMode, onSkeletonFrame, skeletonRef, videoRef]);

  return (
    <div className="pointer-events-auto flex flex-col items-end gap-2">
      {/* Internal offscreen video capture for MediaPipe; raw feed is never rendered visibly */}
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
        className={`hud-label hud-pill flex h-9 items-center gap-2 rounded-full px-3.5 text-foreground/90 transition-all duration-200 hover:border-hud/60 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud landscape-phone:h-8 landscape-phone:px-3 ${flash ? "shadow-glow ring-1 ring-hud" : ""}`}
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
        aria-label="Hand tracking"
        className={`hud-panel w-62 rounded-2xl p-3.5 transition-shadow landscape-phone:max-h-[calc(100dvh-3.75rem)] landscape-phone:w-54 landscape-phone:overflow-y-auto landscape-phone:p-2.5 ${open ? "block" : "hidden"} ${flash ? "shadow-glow ring-1 ring-hud" : ""}`}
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

        <div className="mt-2 flex items-center justify-between gap-2">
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

        <p className="mt-1.5 min-h-4 text-[0.66rem] leading-4 text-muted-foreground">{hint(state)}</p>

        {/* Dedicated dark holographic hand viewport (isolated hand + cyan skeleton; zero raw background) */}
        <div
          data-testid="digital-hand-viewport"
          className={`relative mt-2 h-34 overflow-hidden rounded-xl border border-hud/25 bg-[radial-gradient(circle_at_center,rgba(0,38,76,0.28),rgba(1,4,12,0.96))] landscape-phone:h-22 ${running ? "block" : "hidden"}`}
        >
          <canvas
            ref={canvasRef}
            aria-label="Isolated dual-hand skeleton visualizer"
            className="pointer-events-none absolute inset-0 size-full bg-transparent"
          />
          <button
            type="button"
            onClick={() => {
              setDisplayMode((mode) => (mode === "isolated" ? "skeleton" : "isolated"));
            }}
            className="absolute right-1.5 top-1.5 rounded-full border border-hud/25 bg-space/75 px-2 py-0.5 font-mono text-[0.52rem] uppercase tracking-wider text-hud/85 transition-colors hover:border-hud hover:text-hud"
          >
            {displayMode === "isolated" ? "Hand" : "Skeleton"}
          </button>
          {running && state.handCount === 0 ? (
            <span className="pointer-events-none absolute inset-x-0 bottom-2 text-center font-mono text-[0.56rem] tracking-widest text-hud/55">
              AWAITING HANDS
            </span>
          ) : null}
        </div>

        {running ? (
          <div className="mt-2.5 h-0.5 w-full overflow-hidden rounded-full bg-hud/15">
            <div
              className="h-full rounded-full bg-hud transition-[width] duration-150"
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
          className="hud-label mt-3 flex h-9 w-full items-center justify-center rounded-full border border-hud/40 bg-hud/6 text-foreground transition-all duration-200 hover:border-hud/80 hover:bg-hud/14 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud landscape-phone:h-8"
        >
          {running ? "Stop tracking" : "Activate camera"}
        </button>
      </section>
    </div>
  );
}
