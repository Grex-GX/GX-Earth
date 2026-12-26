import { ArrowLeft } from "lucide-react";
import type { ReactElement } from "react";

import { GesturePanel } from "@/components/gesture/GesturePanel";
import type { GestureInput } from "@/lib/gestures/gesture-input";
import { Logo } from "./Logo";
import { StatusDot } from "./StatusDot";

export function ExplorationOverlay({
  onExit,
  gesture,
  isOnline = true,
}: {
  onExit: () => void;
  gesture: GestureInput;
  isOnline?: boolean;
}): ReactElement {
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col px-4 pb-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.25rem))] pt-[max(1rem,env(safe-area-inset-top))] duration-700 animate-in fade-in desktop:block desktop:p-0 landscape-phone:block landscape-phone:p-0">
      {/* Brand: centered on mobile portrait; top-left on desktop and mobile landscape */}
      <header className="flex flex-col items-center gap-2 desktop:contents landscape-phone:absolute landscape-phone:left-[max(1rem,env(safe-area-inset-left))] landscape-phone:top-[max(0.7rem,env(safe-area-inset-top))] landscape-phone:z-20 landscape-phone:flex-row landscape-phone:items-start">
        <div className="desktop:absolute desktop:left-10 desktop:top-8">
          <Logo align="start" compact className="hidden desktop:flex landscape-phone:flex" />
          <Logo align="center" compact className="desktop:hidden landscape-phone:hidden" />
        </div>
        {isOnline ? null : (
          <div className="desktop:hidden landscape-phone:hidden">
            <StatusDot label="Offline · cached" variant="offline" />
          </div>
        )}
      </header>

      {/* Single GesturePanel instance (survives portrait <-> landscape rotation): bottom-right opening upward on portrait; top-right opening downward on desktop/landscape */}
      <div className="absolute bottom-[max(1.25rem,calc(env(safe-area-inset-bottom)+0.25rem))] right-4 z-20 desktop:bottom-auto desktop:right-10 desktop:top-8 landscape-phone:bottom-auto landscape-phone:right-[max(1rem,env(safe-area-inset-right))] landscape-phone:top-[max(0.7rem,env(safe-area-inset-top))]">
        <GesturePanel input={gesture} />
      </div>

      {/* Bottom-left navigation control */}
      <div className="mt-auto flex items-center gap-2.5 desktop:absolute desktop:bottom-8 desktop:left-10 landscape-phone:absolute landscape-phone:bottom-[max(0.75rem,env(safe-area-inset-bottom))] landscape-phone:left-[max(1rem,env(safe-area-inset-left))]">
        <button
          type="button"
          onClick={onExit}
          className="hud-label hud-pill pointer-events-auto flex h-9 shrink-0 items-center justify-center gap-2 rounded-full px-3.5 text-[0.6rem] text-foreground/90 transition-all duration-200 hover:border-hud/60 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud desktop:h-10 desktop:gap-2.5 desktop:px-4 desktop:text-[0.65rem] landscape-phone:h-8 landscape-phone:px-3.5"
        >
          <ArrowLeft className="size-3.5 text-hud" />
          Exit
        </button>
        {isOnline ? null : (
          <div className="hidden desktop:block landscape-phone:block">
            <StatusDot label="Offline · cached" variant="offline" />
          </div>
        )}
      </div>
    </div>
  );
}
