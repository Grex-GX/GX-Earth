import type { ReactElement } from "react";

export function StatusDot({ label }: { label: string }): ReactElement {
  return (
    <p className="hud-label flex items-center gap-2">
      <span className="relative flex size-1.5">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-online opacity-60 motion-reduce:animate-none" />
        <span className="relative inline-flex size-1.5 rounded-full bg-online" />
      </span>
      {label}
    </p>
  );
}
