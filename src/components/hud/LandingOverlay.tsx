import type { ReactElement } from "react";

import { DEMO_LAT, DEMO_LNG } from "@/lib/earth-config";
import { EnterButton } from "./EnterButton";
import { Logo } from "./Logo";
import { StatusDot } from "./StatusDot";

function Coordinate({
  label,
  value,
  align = "start",
}: {
  label: string;
  value: string;
  align?: "start" | "end";
}): ReactElement {
  return (
    <div className={align === "end" ? "text-right" : undefined}>
      <p className="hud-label text-muted-foreground/75">{label}</p>
      <p className="mt-1 font-mono text-[0.7rem] tracking-wider text-foreground/85">{value}</p>
    </div>
  );
}

export function LandingOverlay({ onEnter }: { onEnter: () => void }): ReactElement {
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] duration-700 animate-in fade-in desktop:px-10 desktop:pb-10 desktop:pt-9 landscape-phone:px-[max(1.25rem,env(safe-area-inset-left))] landscape-phone:pr-[max(1.25rem,env(safe-area-inset-right))] landscape-phone:pb-[max(0.75rem,env(safe-area-inset-bottom))] landscape-phone:pt-[max(0.75rem,env(safe-area-inset-top))]">
      {/* Top header: centered on desktop/portrait, split compact rail on mobile landscape */}
      <header className="flex items-center justify-center landscape-phone:justify-between">
        <div className="hidden desktop:block desktop:w-36" />
        <Logo align="center" compact className="landscape-phone:hidden" />
        <Logo align="start" compact className="hidden landscape-phone:flex" />
        <div className="hidden desktop:flex desktop:w-36 desktop:justify-end landscape-phone:flex">
          <StatusDot label="System online" />
        </div>
      </header>

      {/* Hero title block: top-center on desktop/portrait, compact left rail on mobile landscape */}
      <div className="mt-[2.5vh] text-center desktop:mt-[1.5vh] landscape-phone:my-auto landscape-phone:max-w-[16.5rem] landscape-phone:text-left">
        <p className="hud-label flex items-center justify-center gap-2.5 text-hud/85 landscape-phone:justify-start landscape-phone:text-[0.58rem]">
          <span className="h-px w-5 bg-hud/60 landscape-phone:w-4" />
          Orbital telemetry interface
        </p>
        <h1 className="mt-2 font-display font-medium leading-[0.94] tracking-[0.14em] text-glow landscape-phone:mt-1.5">
          <span className="block text-[clamp(2.2rem,9.5vw,3.6rem)] text-foreground desktop:inline landscape-phone:block landscape-phone:text-[clamp(1.55rem,7dvh,2.2rem)]">
            EXPLORE{" "}
          </span>
          <span className="block text-[clamp(2.2rem,9.5vw,3.6rem)] text-hud desktop:inline landscape-phone:block landscape-phone:text-[clamp(1.55rem,7dvh,2.2rem)]">
            EARTH
          </span>
        </h1>
        <p className="mt-2 text-xs tracking-[0.14em] text-foreground/80 drop-shadow-[0_2px_10px_rgba(2,4,9,0.95)] desktop:text-sm landscape-phone:mt-1.5 landscape-phone:text-[0.7rem]">
          One planet. Infinite perspective.
        </p>

        <div className="pointer-events-auto mt-3 hidden landscape-phone:block">
          <EnterButton onClick={onEnter} />
        </div>
      </div>

      {/* Desktop lateral coordinate markers */}
      <div className="absolute left-10 top-1/2 hidden -translate-y-1/2 desktop:block">
        <Coordinate label="LAT · REF" value={DEMO_LAT} />
      </div>
      <div className="absolute right-10 top-1/2 hidden -translate-y-1/2 desktop:block">
        <Coordinate label="LNG · REF" value={DEMO_LNG} align="end" />
      </div>

      {/* Bottom CTA & telemetry bar */}
      <div className="mt-auto flex flex-col items-center gap-3.5 landscape-phone:flex-row landscape-phone:justify-between">
        <div className="flex w-full justify-between desktop:hidden landscape-phone:hidden">
          <Coordinate label="LAT · REF" value={DEMO_LAT} />
          <Coordinate label="LNG · REF" value={DEMO_LNG} align="end" />
        </div>

        <div className="pointer-events-auto w-full desktop:w-auto landscape-phone:hidden">
          <EnterButton onClick={onEnter} />
        </div>

        <div className="flex w-full items-center justify-between desktop:w-68 landscape-phone:w-auto landscape-phone:gap-5">
          <div className="desktop:hidden landscape-phone:hidden">
            <StatusDot label="System online" />
          </div>
          <p className="hud-label hidden desktop:block landscape-phone:block">GX // 2.0</p>
          <p className="hud-label text-hud/80">SECTOR 01 / 01</p>
        </div>
      </div>
    </div>
  );
}
