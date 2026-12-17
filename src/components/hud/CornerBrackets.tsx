import type { ReactElement } from "react";

const CORNERS = [
  "left-3 top-3 rounded-tl-lg border-l border-t md:left-6 md:top-6 landscape-phone:left-2.5 landscape-phone:top-2.5",
  "right-3 top-3 rounded-tr-lg border-r border-t md:right-6 md:top-6 landscape-phone:right-2.5 landscape-phone:top-2.5",
  "bottom-3 left-3 rounded-bl-lg border-b border-l md:bottom-6 md:left-6 landscape-phone:bottom-2.5 landscape-phone:left-2.5",
  "bottom-3 right-3 rounded-br-lg border-b border-r md:bottom-6 md:right-6 landscape-phone:bottom-2.5 landscape-phone:right-2.5",
];

export function CornerBrackets(): ReactElement {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      {CORNERS.map((c) => (
        <span
          key={c}
          className={`absolute size-4 border-hud/25 md:size-5 landscape-phone:size-3.5 ${c}`}
        />
      ))}
    </div>
  );
}
