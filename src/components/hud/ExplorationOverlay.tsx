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
    <div className="pointer-events-none absolute inset-0 flex flex-col px-5 pb-[max(1.1rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] duration-700 animate-in fade-in desktop:block desktop:p-0 landscape-phone:block landscape-phone:p-0">
      {/* Top bar: GX EARTH brand left; collapsible digital hand-tracking dock right */}
      <header className="flex items-start justify-between gap-3 desktop:contents landscape-phone:absolute landscape-phone:inset-x-[max(1rem,env(safe-area-inset-left))] landscape-phone:right-[max(1rem,env(safe-area-inset-right))] landscape-phone:top-[max(0.7rem,env(safe-area-inset-top))] landscape-phone:z-20 landscape-phone:flex landscape-phone:items-start landscape-phone:justify-between">
        <div className="desktop:absolute desktop:left-10 desktop:top-8">
          <Logo align="start" compact />
        </div>
        <div className="z-20 desktop:absolute desktop:right-10 desktop:top-8">
          <GesturePanel input={gesture} />
        </div>
      </header>

      {/* Bottom-left minimal navigation control */}
      <div className="mt-auto flex items-center gap-2.5 desktop:absolute desktop:bottom-8 desktop:left-10 landscape-phone:absolute landscape-phone:bottom-[max(0.75rem,env(safe-area-inset-bottom))] landscape-phone:left-[max(1rem,env(safe-area-inset-left))]">
        <button
          type="button"
          onClick={onExit}
          className="hud-label hud-pill pointer-events-auto flex h-10 items-center justify-center gap-2.5 rounded-full px-4 text-foreground/90 transition-all duration-200 hover:border-hud/60 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud landscape-phone:h-8 landscape-phone:px-3.5"
        >
          <ArrowLeft className="size-3.5 text-hud" />
          Exit orbit
        </button>
        {isOnline ? null : <StatusDot label="Offline · cached" variant="offline" />}
      </div>
    </div>
  );
}
