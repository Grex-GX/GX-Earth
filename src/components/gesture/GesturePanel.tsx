import { Hand } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import type { GestureInput } from "@/lib/gestures/gesture-input";
import type { GestureName } from "@/lib/gestures/gesture-machine";
import { useHandTracker } from "./useHandTracker";
import type { TrackerState } from "./useHandTracker";

const STATUS_LABEL: Record<TrackerState["status"], string> = {
  off: "Camera off",
  initializing: "Initializing",
  searching: "Searching for hand",
  calibrating: "Calibrating",
  active: "Gesture control active",
  lost: "Hand not detected",
  error: "Camera error",
};

const GESTURE_LABEL: Record<GestureName, string> = {
  none: "Neutral",
  "zoom-in": "Open hand · zoom in",
  "zoom-out": "C-shape · zoom out",
  pinch: "Pinch · slow rotation",
  swipe: "Fast swipe · rotation",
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
    return "Hold one hand naturally in front of the camera";
  }
  if (state.status === "calibrating") {
    return `Hold still · ${Math.round(state.calibration * 100)}%`;
  }
  if (state.status === "lost") {
    return "Show your hand to resume";
  }
  if (state.status === "active") {
    return state.physical ? "Physical control · gestures paused" : GESTURE_LABEL[state.gesture];
  }
  if (state.status === "initializing") {
    return "Waiting for camera permission";
  }
  return "Video stays on this device";
}

// Compact Gesture Control panel. The camera never starts without a click.
export function GesturePanel({ input }: { input: GestureInput }): ReactElement {
  const { state, videoRef, start, stop } = useHandTracker(input);
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState(false);
  const running = state.status !== "off" && state.status !== "error";

  useEffect(() => {
    setFlash(state.selections > 0);
    const id = window.setTimeout(() => {
      setFlash(false);
    }, 450);
    return () => {
      window.clearTimeout(id);
    };
  }, [state.selections]);

  return (
    <div className="pointer-events-auto absolute right-5 top-[max(4.5rem,calc(env(safe-area-inset-top)+3.5rem))] flex flex-col items-end gap-2 md:bottom-40 md:right-14 md:top-auto">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="gesture-panel"
        onClick={() => {
          setOpen((v) => !v);
        }}
        className="hud-label hud-panel flex h-9 items-center gap-2 px-3 text-foreground md:hidden"
      >
        <span className={`size-1.5 rounded-full ${ledClass(state)}`} />
        <Hand className="size-3.5 text-hud" />
        Gesture
      </button>

      <section
        id="gesture-panel"
        aria-label="Gesture control"
        className={`hud-panel w-56 p-3 transition-shadow ${open ? "block" : "hidden"} md:block ${flash ? "shadow-glow ring-1 ring-hud" : ""}`}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="hud-label text-foreground">Gesture control</p>
          <span
            data-testid="gesture-led"
            data-status={state.status}
            className={`size-1.5 shrink-0 rounded-full ${ledClass(state)}`}
          />
        </div>
        <p className="hud-label mt-2 text-hud" role="status">
          {STATUS_LABEL[state.status]}
        </p>
        <p className="mt-1 min-h-8 text-[0.7rem] leading-4 text-muted-foreground">{hint(state)}</p>

        <div
          className={`relative mt-2 h-24 overflow-hidden border border-hud/20 bg-space ${running ? "block" : "hidden"}`}
        >
          <video
            ref={videoRef}
            muted
            playsInline
            aria-label="Camera preview"
            className="size-full -scale-x-100 object-cover opacity-70"
          />
          <span
            aria-hidden="true"
            className="gesture-scan absolute inset-x-0 top-0 h-px bg-hud/60"
          />
        </div>

        {running ? (
          <p className="hud-label mt-2 flex justify-between">
            <span>Confidence</span>
            <span className="text-foreground">{Math.round(state.confidence * 100)}%</span>
          </p>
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
          className="hud-label mt-3 flex h-9 w-full items-center justify-center border border-hud/40 text-foreground transition-colors hover:border-hud hover:text-hud focus-visible:outline-2 focus-visible:outline-hud"
        >
          {running ? "Stop tracking" : "Activate camera"}
        </button>

        <details className="mt-3 border-t border-hud/20 pt-2">
          <summary
            className="hud-label cursor-pointer py-1 text-foreground focus-visible:outline-2 focus-visible:outline-hud"
          >
            Gesture guide
          </summary>
          <ul aria-label="Gesture controls" className="mt-2 space-y-1.5">
            <li className="flex justify-between gap-2 text-[0.65rem] leading-4">
              <span className="text-muted-foreground">Open hand</span>
              <span className="text-right text-foreground">Zoom in</span>
            </li>
            <li className="flex justify-between gap-2 text-[0.65rem] leading-4">
              <span className="text-muted-foreground">C-shape</span>
              <span className="text-right text-foreground">Zoom out</span>
            </li>
            <li className="flex justify-between gap-2 text-[0.65rem] leading-4">
              <span className="text-muted-foreground">Pinch + move</span>
              <span className="text-right text-foreground">Rotate slowly</span>
            </li>
            <li className="flex justify-between gap-2 text-[0.65rem] leading-4">
              <span className="text-muted-foreground">Fast swipe</span>
              <span className="text-right text-foreground">Rotate quickly</span>
            </li>
            <li className="flex justify-between gap-2 text-[0.65rem] leading-4">
              <span className="text-muted-foreground">Fist</span>
              <span className="text-right text-foreground">Neutral</span>
            </li>
          </ul>
        </details>
      </section>
    </div>
  );
}
