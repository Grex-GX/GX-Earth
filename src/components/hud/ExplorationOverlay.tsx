import { ArrowLeft } from "lucide-react";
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
  return (
    <div className="exploration-shell pointer-events-none absolute inset-0 flex flex-col px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] duration-700 animate-in fade-in md:block md:p-0">
      <div className="exploration-default grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 md:absolute md:inset-x-14 md:top-12 md:flex md:justify-between">
        <Logo align="start" />
        <StatusDot label="Global feed active" />
      </div>

      <GesturePanel input={gesture} />

      <div className="exploration-default hud-panel mt-auto flex flex-col gap-5 p-5 md:contents">
        <section className="md:absolute md:bottom-28 md:left-14 md:max-w-[22rem]">
          <p className="hud-label">GX / Orbital view</p>
          <h1 className="mt-2 font-display text-[clamp(2.25rem,10vw,3.5rem)] font-normal leading-none tracking-wide text-foreground text-glow md:mt-4">
            Planet Earth
          </h1>
          <div className="hud-label mt-3 space-y-1 text-muted-foreground md:mt-6">
            <p>Live atmospheric visualization</p>
            <p>12,742 km diameter</p>
          </div>
        </section>

        <div className="md:absolute md:bottom-12 md:right-14">
          <ScanBar />
        </div>

        <button
          type="button"
          onClick={onExit}
          className="hud-label pointer-events-auto flex h-12 items-center justify-center gap-3 border border-hud/30 text-foreground transition-colors hover:border-hud hover:text-hud focus-visible:outline-2 focus-visible:outline-hud md:absolute md:bottom-12 md:left-14 md:h-10 md:justify-start md:border-transparent md:px-0"
        >
          <ArrowLeft className="size-4 text-hud" />
          Exit orbit
        </button>
      </div>

      <section className="mobile-hud mobile-landscape-exploration" aria-label="Earth exploration">
        <header className="mobile-landscape-header">
          <Logo align="start" className="mobile-landscape-logo" />
          <StatusDot label="Global feed active" />
        </header>

        <div className="mobile-landscape-planet-info">
          <p className="hud-label">GX / Orbital view</p>
          <h1 className="mobile-landscape-planet-title mt-1 font-display font-normal text-foreground text-glow">
            Planet Earth
          </h1>
          <p className="mobile-landscape-planet-meta mt-1 text-muted-foreground">
            12,742 km · Exploring
          </p>
          <button
            type="button"
            onClick={onExit}
            className="mobile-landscape-exit hud-label pointer-events-auto mt-3 flex items-center gap-2 text-foreground transition-colors hover:border-hud hover:text-hud focus-visible:outline-2 focus-visible:outline-hud"
          >
            <ArrowLeft className="size-3.5 text-hud" />
            Exit orbit
          </button>
        </div>

        <div className="mobile-landscape-scan">
          <ScanBar />
        </div>
      </section>
    </div>
  );
}
