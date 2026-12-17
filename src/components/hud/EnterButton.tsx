import { ArrowUpRight } from "lucide-react";
import type { ReactElement } from "react";

export function EnterButton({ onClick }: { onClick: () => void }): ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      className="hud-pill group relative flex h-13 w-full items-center justify-center gap-3 overflow-hidden rounded-full border-hud/35 font-display text-sm tracking-[0.32em] text-foreground transition-all duration-300 hover:border-hud/70 hover:bg-hud/12 hover:shadow-[0_0_28px_rgba(0,200,255,0.24)] focus-visible:outline-2 focus-visible:outline-hud desktop:h-14 desktop:w-64 desktop:text-sm landscape-phone:h-10 landscape-phone:w-44 landscape-phone:text-xs"
    >
      <span
        aria-hidden="true"
        className="hud-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-hud/16 to-transparent"
      />
      <span className="relative z-10">ENTER</span>
      <ArrowUpRight className="relative z-10 size-4 text-hud transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
    </button>
  );
}
