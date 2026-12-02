import { ArrowUpRight } from "lucide-react";
import type { ReactElement } from "react";

export function EnterButton({ onClick }: { onClick: () => void }): ReactElement {
  return (
    <button
      type="button"
      onClick={onClick}
      className="hud-frame group relative flex h-16 w-full items-center justify-center gap-4 border border-hud/40 bg-space/60 font-display text-base tracking-[0.35em] text-foreground backdrop-blur-md transition-colors hover:border-hud hover:bg-hud/10 focus-visible:outline-2 focus-visible:outline-hud md:h-[4.5rem] md:w-72 md:text-lg"
    >
      ENTER
      <ArrowUpRight className="size-5 text-hud transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
    </button>
  );
}
