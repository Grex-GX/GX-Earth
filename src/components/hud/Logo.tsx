import type { ReactElement } from "react";

import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }): ReactElement {
  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
      <circle cx="20" cy="20" r="18" stroke="currentColor" strokeWidth="1.4" opacity="0.8" />
      <ellipse
        cx="20"
        cy="20"
        rx="11"
        ry="6"
        stroke="currentColor"
        strokeWidth="1.4"
        transform="rotate(-20 20 20)"
      />
      <circle cx="20" cy="20" r="3" fill="currentColor" />
    </svg>
  );
}

export function Logo({
  align = "center",
  className,
}: {
  align?: "center" | "start";
  className?: string;
}): ReactElement {
  return (
    <div
      className={cn("flex items-center gap-3", align === "center" && "justify-center", className)}
    >
      <LogoMark className="size-8 shrink-0 text-hud md:size-9" />
      <div className="min-w-0">
        <p className="font-display text-base tracking-[0.25em] text-foreground md:text-lg">
          GX <span className="text-hud">EARTH</span>
        </p>
        <p className="hud-label mt-0.5 truncate text-[0.55rem] md:text-[0.6rem]">
          Planetary exploration system
        </p>
      </div>
    </div>
  );
}
