import type { ReactElement } from "react";

import { DEMO_LAT, DEMO_LNG } from "@/lib/earth-config";
import { EnterButton } from "./EnterButton";
import { Logo } from "./Logo";
import { StatusDot } from "./StatusDot";

function Coordinate({ label, value }: { label: string; value: string }): ReactElement {
  return (
    <div>
      <p className="hud-label text-muted-foreground/70">{label}</p>
      <p className="mt-1 font-mono text-[0.7rem] tracking-wider text-foreground/80">{value}</p>
    </div>
  );
}

export function LandingOverlay({ onEnter }: { onEnter: () => void }): ReactElement {
  return (
    <div className="landing-shell pointer-events-none absolute inset-0 flex flex-col px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1.75rem,env(safe-area-inset-top))] duration-700 animate-in fade-in md:px-10 md:pb-10 md:pt-10">
      <div className="landing-default contents">
        <Logo />

        <div className="mt-[8vh] text-center md:mt-[6vh]">
          <p className="hud-label flex items-center justify-center gap-3">
            <span className="h-px w-6 bg-hud/60" />
            Live planetary model
          </p>
          <h1 className="mt-3 font-display font-medium leading-[0.95] tracking-[0.12em] text-glow">
            <span className="block text-[clamp(2.9rem,13vw,6.5rem)] text-foreground">EXPLORE</span>
            <span className="block text-[clamp(2.9rem,13vw,6.5rem)] text-hud">EARTH</span>
          </h1>
          <p className="mt-3 text-sm tracking-[0.12em] text-muted-foreground">
            One planet. Infinite perspective.
          </p>
        </div>

        <div className="absolute left-10 top-1/2 hidden md:block">
          <Coordinate label="LAT · DEMO" value={DEMO_LAT} />
        </div>
        <div className="absolute right-10 top-1/2 hidden text-right md:block">
          <Coordinate label="LNG · DEMO" value={DEMO_LNG} />
        </div>

        <div className="mt-auto flex flex-col items-center gap-4">
          <div className="flex w-full justify-between md:hidden">
            <Coordinate label="LAT · DEMO" value={DEMO_LAT} />
            <div className="text-right">
              <Coordinate label="LNG · DEMO" value={DEMO_LNG} />
            </div>
          </div>
          <div className="pointer-events-auto w-full md:w-auto">
            <EnterButton onClick={onEnter} />
          </div>
          <div className="flex w-full justify-between md:w-72">
            <StatusDot label="System online" />
            <p className="hud-label">01 / 01</p>
          </div>
        </div>
      </div>

      <section className="mobile-hud mobile-landscape-landing" aria-label="GX SPACE landing">
        <header className="mobile-landscape-header">
          <Logo align="start" className="mobile-landscape-logo" />
          <StatusDot label="System online" />
        </header>

        <div className="mobile-landscape-landing-copy">
          <p className="hud-label">Live planetary model</p>
          <h1 className="mobile-landscape-title mt-2 font-display font-medium text-glow">
            <span className="block text-foreground">EXPLORE</span>
            <span className="block text-hud">EARTH</span>
          </h1>
          <p className="mobile-landscape-subtitle mt-2 text-muted-foreground">
            One planet. Infinite perspective.
          </p>
          <div className="pointer-events-auto mt-4 w-full">
            <EnterButton onClick={onEnter} />
          </div>
        </div>

        <p className="mobile-landscape-index hud-label">01 / 01</p>
      </section>
    </div>
  );
}
