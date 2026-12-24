import type { ReactElement } from "react";

import { cn } from "@/lib/utils";

export function StatusDot({
  label,
  variant = "online",
  className,
}: {
  label: string;
  variant?: "online" | "offline";
  className?: string;
}): ReactElement {
  const isOffline = variant === "offline";
  return (
    <p
      className={cn(
        "hud-label hud-pill inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-foreground/85 landscape-phone:px-2 landscape-phone:py-0.5 landscape-phone:text-[0.58rem]",
        className,
      )}
    >
      <span className="relative flex size-1.5 shrink-0">
        {isOffline ? null : (
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-online opacity-60 motion-reduce:animate-none" />
        )}
        <span
          className={cn(
            "relative inline-flex size-1.5 rounded-full",
            isOffline ? "bg-amber-400" : "bg-online",
          )}
        />
      </span>
      <span className="truncate">{label}</span>
    </p>
  );
}
