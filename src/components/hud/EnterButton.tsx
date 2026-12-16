import { ArrowUpRight } from "lucide-react";
import type { ReactElement } from "react";

export function EnterButton({ onClick }: { onClick: () => void }): ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      className="hud-frame group relative flex h-14 w-full items-center justify-center gap-3.5 overflow-hidden border border-hud/45 bg-space/75 font-display text-sm tracking-[0.35em] text-foreground shadow-[0_0_24px_rgba(0,200,255,0.14)] backdrop-blur-md transition-all hover:border-hud hover:bg-hud/12 hover:shadow-[0_0_28px_rgba(0,200,255,0.28)] focus-visible:outline-2 focus-visible:outline-hud md:h-16 md:w-68 md:text-base landscape-phone:h-10 landscape-phone:w-48 landscape-phone:text-xs"
    >
      <span
        aria-hidden="true"
        className="hud-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-hud/18 to-transparent"
      />
      <span className="relative z-10">ENTER</span>
      <ArrowUpRight className="relative z-10 size-4.5 text-hud transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
    </button>
  );
}
