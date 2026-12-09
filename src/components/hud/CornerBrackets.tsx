import type { ReactElement } from "react";

const CORNERS = [
  "left-3 top-3 border-l border-t md:left-6 md:top-6",
  "right-3 top-3 border-r border-t md:right-6 md:top-6",
  "bottom-3 left-3 border-b border-l md:bottom-6 md:left-6",
  "bottom-3 right-3 border-b border-r md:bottom-6 md:right-6",
];

export function CornerBrackets(): ReactElement {
  return (
    <div aria-hidden="true" className="corner-brackets pointer-events-none absolute inset-0">
      {CORNERS.map((c) => (
        <span key={c} className={`absolute size-5 border-hud/50 md:size-7 ${c}`} />
      ))}
    </div>
  );
}
