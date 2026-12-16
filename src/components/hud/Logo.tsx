import type { ReactElement } from "react";

import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }): ReactElement {
  return (
    <svg viewBox="0 0 44 44" className={className} fill="none" aria-hidden="true">
      <circle
        cx="22"
        cy="22"
        r="19"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeDasharray="16 6 4 6"
        opacity="0.72"
      />
      <circle cx="22" cy="22" r="14.5" stroke="currentColor" strokeWidth="0.9" opacity="0.32" />
      <ellipse
        cx="22"
        cy="22"
        rx="16.5"
        ry="6.5"
        stroke="currentColor"
        strokeWidth="1.35"
        transform="rotate(-24 22 22)"
      />
      <path
        d="M22 2V5M22 39V42M2 22H5M39 22H42"
        stroke="currentColor"
        strokeWidth="1.2"
        opacity="0.65"
      />
      <circle cx="22" cy="22" r="3.2" fill="currentColor" />
      <circle cx="34.5" cy="14" r="1.4" fill="currentColor" opacity="0.9" />
    </svg>
  );
}

export function Logo({
  align = "center",
  compact = false,
  className,
}: {
  align?: "center" | "start";
  compact?: boolean;
  className?: string;
}): ReactElement {
  return (
    <div
      className={cn(
        "flex items-center gap-2.5 md:gap-3",
        align === "center" && "justify-center",
        className,
      )}
    >
      <LogoMark
        className={cn(
          "shrink-0 text-hud drop-shadow-[0_0_10px_rgba(0,200,255,0.35)]",
          compact ? "size-7" : "size-8 md:size-9",
        )}
      />
      <div className="min-w-0">
        <p
          className={cn(
            "font-display tracking-[0.26em] text-foreground",
            compact ? "text-sm" : "text-base md:text-lg",
          )}
        >
          GX <span className="text-hud">SPACE</span>
        </p>
        <p
          className={cn(
            "hud-label mt-0.5 truncate text-[0.55rem] md:text-[0.6rem]",
            compact && "landscape-phone:hidden",
          )}
        >
          Planetary exploration system
        </p>
      </div>
    </div>
  );
}
