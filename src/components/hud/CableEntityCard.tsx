import { Crosshair, MapPin, X } from "lucide-react";
import { useEffect } from "react";
import type { ReactElement } from "react";

import type { SubmarineCablesController } from "@/lib/cables/useSubmarineCables";

export function CableEntityCard({
  selectedId,
  cables,
  onFocusCorridor,
  onFocusStation,
  onClose,
}: {
  selectedId: string;
  cables: SubmarineCablesController;
  onFocusCorridor: () => void;
  onFocusStation: (lat: number, lng: number) => void;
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

      <div className="mt-2.5 rounded-xl border border-hud/12 bg-space/45 px-2.5 py-1.5">
        <p className="hud-label text-[0.5rem]">Operator / Consortium</p>
        <p className="mt-0.5 truncate text-[0.66rem] text-foreground/90">{cable.operator}</p>
      </div>

      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <div className="rounded-xl border border-hud/12 bg-space/45 px-2 py-1.5">
          <p className="hud-label text-[0.48rem]">Length</p>
          <p translate="no" className="notranslate mt-0.5 font-mono text-[0.64rem] text-foreground">
            {`${cable.lengthKm.toLocaleString("en-US")} km`}
          </p>
        </div>
        <div className="rounded-xl border border-hud/12 bg-space/45 px-2 py-1.5">
          <p className="hud-label text-[0.48rem]">Capacity</p>
          <p translate="no" className="notranslate mt-0.5 font-mono text-[0.64rem] text-foreground">
            {cable.capacityTbps === null ? "—" : `${String(cable.capacityTbps)} Tbps`}
          </p>
        </div>
        <div className="rounded-xl border border-hud/12 bg-space/45 px-2 py-1.5">
          <p className="hud-label text-[0.48rem]">RFS</p>
          <p translate="no" className="notranslate mt-0.5 font-mono text-[0.64rem] text-foreground">
            {String(cable.rfsYear)}
          </p>
        </div>
      </div>

      {cable.landingStations.length > 0 ? (
        <div className="mt-2.5">
          <p className="hud-label text-[0.5rem]">Landing Stations (click to focus)</p>
          <div className="mt-1.5 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
            {cable.landingStations.map((station) => (
              <button
                key={`${cable.id}-${station.name}`}
                type="button"
                onClick={() => {
                  onFocusStation(station.lat, station.lng);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-hud/25 bg-space/55 px-2 py-1 font-mono text-[0.54rem] text-foreground/85 transition-colors hover:border-hud hover:bg-hud/15 hover:text-hud"
              >
                <MapPin className="size-2.5 text-teal-300" />
                <span className="max-w-[9rem] truncate">{station.name}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onFocusCorridor}
          className="hud-label touch-manipulation flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full border border-hud/35 bg-hud/8 px-3 text-[0.58rem] text-foreground transition-colors hover:border-hud/70 hover:bg-hud/16 hover:text-hud"
        >
          <Crosshair className="size-3 text-hud" />
          Focus Corridor
        </button>
      </div>
    </aside>
  );
}
