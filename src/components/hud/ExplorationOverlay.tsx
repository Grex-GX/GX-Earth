import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import type { ReactElement } from "react";

import { GesturePanel } from "@/components/gesture/GesturePanel";
import type { GestureInput } from "@/lib/gestures/gesture-input";
import { Logo } from "./Logo";
import { ScanBar } from "./ScanBar";
import { StatusDot } from "./StatusDot";

export function ExplorationOverlay({
  onExit,
  gesture,
}: {
  onExit: () => void;
  gesture: GestureInput;
}): ReactElement {
  const [gestureOpen, setGestureOpen] = useState(false);

  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] duration-700 animate-in fade-in desktop:block desktop:p-0 landscape-phone:block landscape-phone:p-0">
      {/* Top bar */}
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 desktop:absolute desktop:inset-x-12 desktop:top-10 desktop:flex desktop:justify-between landscape-phone:absolute landscape-phone:inset-x-[max(1rem,env(safe-area-inset-left))] landscape-phone:right-[max(1rem,env(safe-area-inset-right))] landscape-phone:top-[max(0.65rem,env(safe-area-inset-top))] landscape-phone:flex landscape-phone:items-center landscape-phone:justify-between">
        <Logo align="start" compact />
        <div className="flex items-center gap-2 landscape-phone:mr-36">
          <StatusDot label="Global feed active" />
        </div>
      </header>

      {/* Discreet collapsible Gesture Control dock */}
      <div className="pointer-events-none absolute right-5 top-[max(4.25rem,calc(env(safe-area-inset-top)+3rem))] z-20 desktop:right-12 desktop:top-22 landscape-phone:right-[max(1rem,env(safe-area-inset-right))] landscape-phone:top-[max(0.6rem,env(safe-area-inset-top))]">
        <GesturePanel input={gesture} onOpenChange={setGestureOpen} />
      </div>

      {/* Bottom planetary telemetry + Exit Orbit */}
      <div className="hud-panel mt-auto flex flex-col gap-3.5 rounded-sm p-4 desktop:contents landscape-phone:contents">
        <section className="desktop:hud-panel desktop:absolute desktop:bottom-24 desktop:left-12 desktop:max-w-[19rem] desktop:rounded-sm desktop:px-4 desktop:py-3 landscape-phone:hidden">
          <p className="hud-label text-hud/85">GX // Orbital view</p>
          <h1 className="mt-1.5 font-display text-[clamp(1.75rem,8vw,2.65rem)] font-normal leading-none tracking-wide text-foreground text-glow desktop:mt-2 desktop:text-3xl">
            Planet Earth
          </h1>
          <p className="hud-label mt-2 text-muted-foreground desktop:mt-2.5">
            12,742 km · Holographic telemetry
          </p>
        </section>

        <div
          className={`desktop:hud-panel desktop:absolute desktop:bottom-10 desktop:right-12 desktop:rounded-sm desktop:px-3.5 desktop:py-2.5 landscape-phone:hud-panel landscape-phone:absolute landscape-phone:bottom-[max(0.65rem,env(safe-area-inset-bottom))] landscape-phone:right-[max(1rem,env(safe-area-inset-right))] landscape-phone:rounded-sm landscape-phone:px-3 landscape-phone:py-2 ${gestureOpen ? "landscape-phone:hidden" : ""}`}
        >
          <ScanBar />
        </div>

        <div className="flex items-center gap-3 desktop:absolute desktop:bottom-10 desktop:left-12 landscape-phone:absolute landscape-phone:bottom-[max(0.65rem,env(safe-area-inset-bottom))] landscape-phone:left-[max(1rem,env(safe-area-inset-left))]">
          <button
            type="button"
            onClick={onExit}
            className="hud-label hud-pill pointer-events-auto flex h-10 w-full items-center justify-center gap-2.5 rounded-sm px-4 text-foreground transition-colors hover:border-hud hover:text-hud focus-visible:outline-2 focus-visible:outline-hud desktop:w-auto landscape-phone:h-8 landscape-phone:w-auto landscape-phone:px-3"
          >
            <ArrowLeft className="size-3.5 text-hud" />
            Exit orbit
          </button>
          <p className="hud-label hidden text-foreground/80 landscape-phone:block">
            Planet Earth · 12,742 km
          </p>
        </div>
      </div>
    </div>
  );
}
