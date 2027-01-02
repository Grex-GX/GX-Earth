import { ChevronDown, ChevronUp, GripHorizontal, Hand } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

import { DraggablePanel } from "@/components/hud/DraggablePanel";
import type { SceneDiagnosticsRef } from "@/lib/diagnostics/scene-diagnostics";
import type { GestureInput } from "@/lib/gestures/gesture-input";
import type { GestureName } from "@/lib/gestures/gesture-machine";
import {
  HAND_SKELETON_STYLE,
  drawHandSkeleton,
  drawHolographicBackdrop,
} from "@/lib/gestures/hand-skeleton";
import type { SkeletonFrame } from "@/lib/gestures/hand-skeleton";
import { getTranslations } from "@/lib/i18n/translations";
import type { AppLanguage, PanelId, PanelOffset } from "@/lib/settings/config-store";
import { useHandTracker } from "./useHandTracker";
import type { TrackerState } from "./useHandTracker";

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
  return "Cyan skeleton only · local processing";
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
      translate="no"
      className={`notranslate inline-flex h-5 min-w-5 items-center justify-center rounded-full border px-1.5 font-mono text-[0.6rem] transition-colors ${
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
// the viewport renders only the uniform cyan digital skeleton on a dark holographic backdrop.
export function GesturePanel({
  input,
  onOpenChange,
  defaultOpen = false,
  language = "en",
  panelOffset = null,
  panelZIndex,
  onFocusPanel,
  onPanelOffsetChange,
  diagnosticsRef,
}: {
  input: GestureInput;
  onOpenChange?: (open: boolean) => void;
  defaultOpen?: boolean;
  language?: AppLanguage;
  panelOffset?: PanelOffset | null;
  panelZIndex?: number | undefined;
  onFocusPanel?: ((panelId: PanelId) => void) | undefined;
  onPanelOffsetChange?: (panelId: PanelId, offset: PanelOffset) => void;
  diagnosticsRef?: SceneDiagnosticsRef | undefined;
}): ReactElement {
  const { state, videoRef, skeletonRef, onSkeletonFrame, start, stop } = useHandTracker(input);
  const [open, setOpen] = useState(defaultOpen);
  const t = getTranslations(language);
  const [flash, setFlash] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const running = state.status !== "off" && state.status !== "error";

  const toggleOpen = useCallback((): void => {
    setOpen((prev) => !prev);
  }, []);

  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  // Publish real Hand Tracking FPS & inference latency into the centralized Developer diagnostics.
  useEffect(() => {
    if (diagnosticsRef === undefined) {
      return () => {};
    }
    const diag = diagnosticsRef.current;
    diag.handTrackingActive = running;
    diag.handTrackingFps = running && state.fps > 0 ? state.fps : null;
    diag.handTrackingInferenceMs = running && state.latencyMs > 0 ? state.latencyMs : null;
    return () => {
      if (!running) {
        const cur = diagnosticsRef.current;
        cur.handTrackingActive = false;
        cur.handTrackingFps = null;
        cur.handTrackingInferenceMs = null;
      }
    };
  }, [diagnosticsRef, running, state.fps, state.latencyMs]);

  useEffect(() => {
    if (diagnosticsRef === undefined) {
      return () => {};
    }
    return () => {
      const cur = diagnosticsRef.current;
      cur.handTrackingActive = false;
      cur.handTrackingFps = null;
      cur.handTrackingInferenceMs = null;
    };
  }, [diagnosticsRef]);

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

    const isMobile =
      window.matchMedia("(pointer: coarse)").matches ||
      window.innerWidth < 768 ||
      (window.innerHeight <= 520 && window.innerWidth > window.innerHeight);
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
      const dpr = isMobile ? 1 : Math.min(2, window.devicePixelRatio || 1);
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

      drawHandSkeleton(ctx, rect.width, rect.height, frame, now, reducedMotion, HAND_SKELETON_STYLE, {
        clear: false,
        showBackdrop: false,
        enableShadowBlur: !isMobile,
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
    };
  }, [open, running, onSkeletonFrame, skeletonRef]);

  return (
    <div className="pointer-events-auto flex flex-col-reverse items-end gap-2 desktop:flex-col landscape-phone:flex-col">
      {/* Internal hidden video capture for MediaPipe; kept inside viewport for Android decoding, never visibly shown */}
      <video
        ref={videoRef}
        autoPlay
        muted
        playsInline
        aria-hidden="true"
        tabIndex={-1}
        className="pointer-events-none fixed bottom-0 right-0 size-[2px] opacity-0"
      />

      <button
        type="button"
        aria-expanded={open}
        aria-controls="gesture-panel"
        onClick={toggleOpen}
        className={`hud-label hud-pill touch-manipulation flex h-9 items-center gap-1.5 rounded-full px-3 text-[0.6rem] text-foreground/90 transition-all duration-200 hover:border-hud/60 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud desktop:gap-2 desktop:px-3.5 desktop:text-[0.65rem] landscape-phone:h-8 landscape-phone:gap-2 landscape-phone:px-3 ${flash ? "shadow-glow ring-1 ring-hud" : ""}`}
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

      <DraggablePanel
        panelId="gesture"
        offset={panelOffset}
        zIndex={panelZIndex}
        onFocus={onFocusPanel}
        onOffsetChange={(id, next) => {
          onPanelOffsetChange?.(id, next);
        }}
        className={open ? "block" : "hidden"}
      >
        <section
          id="gesture-panel"
          aria-label={t.gesture.title}
          className={`hud-panel max-h-[56dvh] w-[min(calc(100vw-2rem),16rem)] overflow-y-auto rounded-2xl p-3 transition-shadow desktop:max-h-none desktop:w-62 desktop:overflow-visible desktop:p-3.5 landscape-phone:max-h-[calc(100dvh-3.75rem)] landscape-phone:w-54 landscape-phone:p-2.5 ${flash ? "shadow-glow ring-1 ring-hud" : ""}`}
        >
          <div
            data-drag-handle="true"
            title={t.nav.dragPanel}
            className="flex cursor-grab items-center justify-between gap-2 active:cursor-grabbing"
          >
            <div className="flex items-center gap-1.5">
              <GripHorizontal className="size-3.5 text-hud/60" />
              <p className="hud-label text-hud" role="status">
                {STATUS_LABEL[state.status]}
              </p>
            </div>
            <span
              data-testid="tracker-status-pill"
              className="font-mono text-[0.54rem] uppercase tracking-wider text-muted-foreground"
            >
              {running ? "LIVE" : "OFF"}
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
            <span
              data-testid="hand-count"
              translate="no"
              className="notranslate font-mono text-[0.62rem] text-muted-foreground"
            >
              {`${state.handCount}/2`}
            </span>
          </div>
          <span className="truncate font-mono text-[0.6rem] uppercase tracking-wider text-foreground/85">
            {state.status === "active" ? GESTURE_LABEL[state.gesture] : "Standby"}
          </span>
        </div>

        <p className="mt-1.5 min-h-4 text-[0.66rem] leading-4 text-muted-foreground">{hint(state)}</p>

        {/* Dedicated dark holographic hand viewport (cyan skeleton only; zero webcam image) */}
        <div
          data-testid="digital-hand-viewport"
          className={`relative mt-2 h-34 overflow-hidden rounded-xl border border-hud/25 bg-[radial-gradient(circle_at_center,rgba(0,38,76,0.28),rgba(1,4,12,0.96))] landscape-phone:h-22 ${running ? "block" : "hidden"}`}
        >
          <canvas
            ref={canvasRef}
            aria-label="Dual-hand cyan skeleton visualizer"
            className="pointer-events-none absolute inset-0 size-full bg-transparent"
          />
          {running && state.handCount === 0 ? (
            <span className="pointer-events-none absolute inset-x-0 bottom-2 text-center font-mono text-[0.56rem] tracking-widest text-hud/55">
              AWAITING HANDS
            </span>
          ) : null}
        </div>

        {running ? (
          <div
            data-testid="tracker-confidence-bar"
            className="mt-2.5 h-0.5 w-full overflow-hidden rounded-full bg-hud/15"
          >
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
          className="hud-label touch-manipulation mt-3 flex h-9 w-full items-center justify-center rounded-full border border-hud/40 bg-hud/6 text-foreground transition-all duration-200 hover:border-hud/80 hover:bg-hud/14 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud landscape-phone:h-8"
        >
          {running ? t.gesture.stop : t.gesture.start}
        </button>
      </section>
      </DraggablePanel>
    </div>
  );
}
