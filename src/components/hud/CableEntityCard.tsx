import { Crosshair, X } from "lucide-react";
import { useEffect } from "react";
import type { ReactElement } from "react";

import type { SubmarineCablesController } from "@/lib/cables/useSubmarineCables";

export function CableEntityCard({
  selectedId,
  cables,
  onFocus,
  onClose,
}: {
  selectedId: string;
  cables: SubmarineCablesController;
  onFocus: () => void;
  onClose: () => void;
}): ReactElement | null {
  const cable = cables.cables.find((item) => item.id === selectedId) ?? null;

  useEffect(() => {
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  if (cable === null) {
    return null;
  }

  return (
    <aside
      data-testid="cable-entity-card"
      aria-label={`Submarine cable ${cable.name}`}
      className="hud-panel pointer-events-auto w-[min(calc(100vw-2rem),19.5rem)] rounded-2xl p-3.5 desktop:w-80 desktop:p-4 landscape-phone:w-56 landscape-phone:p-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="hud-label text-hud">Submarine Cable</p>
          <span className="inline-flex items-center gap-1 font-mono text-[0.55rem] text-hud">
            <span className="size-1.5 rounded-full bg-teal-400" />
            <span>{cable.sourceKind === "curated" ? "CURATED" : cable.sourceKind.toUpperCase()}</span>
          </span>
        </div>
        <button
          type="button"
          aria-label="Close cable details"
          onClick={onClose}
          className="flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-hud/10 hover:text-hud"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <div className="mt-1.5">
        <h2 className="truncate font-display text-sm tracking-[0.14em] text-foreground desktop:text-base">
          {cable.name}
        </h2>
        <p className="mt-0.5 truncate font-mono text-[0.6rem] tracking-wider text-muted-foreground">
          {cable.corridor}
        </p>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-hud/12 bg-space/45 px-2.5 py-2">
          <p className="hud-label text-[0.52rem]">Length</p>
          <p translate="no" className="notranslate mt-0.5 font-mono text-xs text-foreground">
            {`${cable.lengthKm.toLocaleString("en-US")} km`}
          </p>
        </div>
        <div className="rounded-xl border border-hud/12 bg-space/45 px-2.5 py-2">
          <p className="hud-label text-[0.52rem]">Ready for Service</p>
          <p translate="no" className="notranslate mt-0.5 font-mono text-xs text-foreground">
            {String(cable.rfsYear)}
          </p>
        </div>
      </div>

      {cable.landingPoints.length > 0 ? (
        <div className="mt-2.5 rounded-xl border border-hud/12 bg-space/45 px-2.5 py-2">
          <p className="hud-label text-[0.52rem]">Landing Stations</p>
          <p className="mt-0.5 text-[0.65rem] leading-4 text-foreground/85">
            {cable.landingPoints.join(" · ")}
          </p>
        </div>
      ) : null}

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onFocus}
          className="hud-label touch-manipulation flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full border border-hud/35 bg-hud/8 px-3 text-[0.58rem] text-foreground transition-colors hover:border-hud/70 hover:bg-hud/16 hover:text-hud"
        >
          <Crosshair className="size-3 text-hud" />
          Focus Corridor
        </button>
      </div>
    </aside>
  );
}
