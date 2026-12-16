import type { ReactElement } from "react";

import { cn } from "@/lib/utils";

export function StatusDot({
  label,
  className,
}: {
  label: string;
  className?: string;
}): ReactElement {
  return (
    <p
      className={cn(
        "hud-label hud-pill inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-foreground/85 landscape-phone:px-2 landscape-phone:py-0.5 landscape-phone:text-[0.58rem]",
        className,
      )}
    >
      <span className="relative flex size-1.5 shrink-0">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-online opacity-60 motion-reduce:animate-none" />
        <span className="relative inline-flex size-1.5 rounded-full bg-online" />
      </span>
      <span className="truncate">{label}</span>
    </p>
  );
}
