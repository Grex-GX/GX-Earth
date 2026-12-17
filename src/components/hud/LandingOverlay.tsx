import type { ReactElement } from "react";

import { EnterButton } from "./EnterButton";
import { Logo } from "./Logo";
import { StatusDot } from "./StatusDot";

export function LandingOverlay({ onEnter }: { onEnter: () => void }): ReactElement {
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] duration-700 animate-in fade-in desktop:px-10 desktop:pb-11 desktop:pt-9 landscape-phone:px-[max(1.25rem,env(safe-area-inset-left))] landscape-phone:pr-[max(1.25rem,env(safe-area-inset-right))] landscape-phone:pb-[max(0.85rem,env(safe-area-inset-bottom))] landscape-phone:pt-[max(0.75rem,env(safe-area-inset-top))]">
      {/* Top header: centered brand on desktop/portrait, split compact rail on mobile landscape */}
      <header className="flex items-center justify-center landscape-phone:justify-between">
        <div className="hidden desktop:block desktop:w-36" />
        <Logo align="center" compact className="landscape-phone:hidden" />
        <Logo align="start" compact className="hidden landscape-phone:flex" />
        <div className="hidden desktop:flex desktop:w-36 desktop:justify-end landscape-phone:flex">
          <StatusDot label="System online" />
        </div>
      </header>

      {/* Hero title block: open dark space above Earth on desktop/portrait, compact left rail on mobile landscape */}
      <div className="mt-[2.5vh] text-center desktop:mt-[2vh] landscape-phone:my-auto landscape-phone:max-w-[16rem] landscape-phone:text-left">
        <h1 className="font-display font-medium leading-[0.95] tracking-[0.16em] text-glow">
          <span className="block text-[clamp(2.1rem,9vw,3.4rem)] text-foreground desktop:inline landscape-phone:block landscape-phone:text-[clamp(1.5rem,6.8dvh,2.15rem)]">
            EXPLORE{" "}
          </span>
          <span className="block text-[clamp(2.1rem,9vw,3.4rem)] text-hud desktop:inline landscape-phone:block landscape-phone:text-[clamp(1.5rem,6.8dvh,2.15rem)]">
            EARTH
          </span>
        </h1>
        <p className="mt-2.5 text-xs tracking-[0.14em] text-foreground/75 drop-shadow-[0_2px_12px_rgba(1,3,8,0.95)] desktop:text-sm landscape-phone:mt-1.5 landscape-phone:text-[0.7rem]">
          One planet. Infinite perspective.
        </p>

        <div className="pointer-events-auto mt-3.5 hidden landscape-phone:block">
          <EnterButton onClick={onEnter} />
        </div>
      </div>

      {/* Bottom CTA */}
      <div className="mt-auto flex flex-col items-center gap-3 landscape-phone:hidden">
        <div className="pointer-events-auto w-full max-w-xs desktop:w-auto">
          <EnterButton onClick={onEnter} />
        </div>
        <div className="desktop:hidden">
          <StatusDot label="System online" />
        </div>
      </div>
    </div>
  );
}
