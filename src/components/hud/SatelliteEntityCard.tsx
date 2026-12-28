import { Crosshair, Navigation, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import { formatCoordinates } from "@/lib/flights/dead-reckoning";
import type { PropagatedSatellite } from "@/lib/satellites/types";
import type { LiveSatellitesController } from "@/lib/satellites/useLiveSatellites";

export function SatelliteEntityCard({
  selectedId,
  satellites,
  following,
  trajectoriesVisible,
  onToggleTrajectories,
  onFocus,
  onToggleFollow,
  onClose,
}: {
  selectedId: string;
  satellites: LiveSatellitesController;
  following: boolean;
  trajectoriesVisible?: boolean;
  onToggleTrajectories?: () => void;
  onFocus: () => void;
  onToggleFollow: () => void;
  onClose: () => void;
}): ReactElement | null {
  const [view, setView] = useState<PropagatedSatellite | null>(() =>
    satellites.store.getLiveById(selectedId),
  );

  useEffect(() => {
    const sync = (): void => {
      const next = satellites.store.getLiveById(selectedId);
      if (next !== null) {
        setView(next);
      }
    };
    sync();
    const id = window.setInterval(sync, 1000);
    return () => {
      window.clearInterval(id);
    };
  }, [selectedId, satellites.store, satellites.observedAtMs]);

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

  if (view === null) {
    return null;
  }

  const isDemo = satellites.status === "demo";
  const isLive = satellites.status === "live";
  const badgeText = isDemo ? "DEMO" : isLive ? "LIVE" : "CACHED · STALE";
  const badgeDot = isDemo ? "bg-amber-300" : isLive ? "bg-online" : "bg-amber-400";
  const badgeColor = isDemo
    ? "text-amber-200/95"
    : isLive
      ? "text-online"
      : "text-amber-300/90";

  return (
    <aside
      data-testid="satellite-entity-card"
      aria-label={`Satellite ${view.element.name}`}
      className="hud-panel pointer-events-auto w-[min(calc(100vw-2rem),19.5rem)] rounded-2xl p-3.5 desktop:w-80 desktop:p-4 landscape-phone:w-56 landscape-phone:p-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="hud-label text-hud">Satellite</p>
          <span className={`inline-flex items-center gap-1 font-mono text-[0.55rem] ${badgeColor}`}>
            <span className={`size-1.5 rounded-full ${badgeDot}`} />
            <span>{badgeText}</span>
          </span>
        </div>
        <button
          type="button"
          aria-label="Close satellite details"
          onClick={onClose}
          className="flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-hud/10 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <div className="mt-1.5">
        <h2 className="truncate font-display text-sm tracking-[0.14em] text-foreground desktop:text-base">
          {view.element.name}
        </h2>
        <p className="mt-0.5 truncate font-mono text-[0.6rem] tracking-wider text-muted-foreground">
          {`NORAD ${view.element.noradId} · ${view.element.orbitRegime} · ${view.element.satClass.toUpperCase()}`}
        </p>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-hud/12 bg-space/45 px-2.5 py-2">
          <p className="hud-label text-[0.52rem]">Altitude</p>
          <p translate="no" className="notranslate mt-0.5 font-mono text-xs text-foreground">
            {`${Math.round(view.altitudeKm).toLocaleString("en-US")} km`}
          </p>
        </div>
        <div className="rounded-xl border border-hud/12 bg-space/45 px-2.5 py-2">
          <p className="hud-label text-[0.52rem]">Velocity</p>
          <p translate="no" className="notranslate mt-0.5 font-mono text-xs text-foreground">
            {`${view.speedKmS.toFixed(2)} km/s`}
          </p>
        </div>
        <div className="rounded-xl border border-hud/12 bg-space/45 px-2.5 py-2">
          <p className="hud-label text-[0.52rem]">Inclination</p>
          <p translate="no" className="notranslate mt-0.5 font-mono text-xs text-foreground">
            {`${view.element.inclinationDeg.toFixed(1)}°`}
          </p>
        </div>
        <div className="rounded-xl border border-hud/12 bg-space/45 px-2.5 py-2">
          <p className="hud-label text-[0.52rem]">Period</p>
          <p translate="no" className="notranslate mt-0.5 font-mono text-xs text-foreground">
            {`${Math.round(view.element.periodMin)} min`}
          </p>
        </div>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <p
          translate="no"
          className="notranslate truncate font-mono text-[0.58rem] tracking-wider text-muted-foreground/80"
        >
          {formatCoordinates(view.latDeg, view.lngDeg)}
        </p>
        <span translate="no" className="notranslate shrink-0 font-mono text-[0.52rem] text-muted-foreground">
          {`e=${view.element.eccentricity.toFixed(4)} · Ω=${view.element.raanDeg.toFixed(1)}°`}
        </span>
      </div>

      {onToggleTrajectories === undefined ? null : (
        <div className="mt-2 flex items-center justify-between rounded-xl border border-hud/12 bg-space/45 px-2.5 py-1.5">
          <span className="hud-label text-[0.52rem]">Orbital path &amp; nadir</span>
          <button
            type="button"
            aria-pressed={trajectoriesVisible ?? true}
            onClick={onToggleTrajectories}
            className={`font-mono text-[0.54rem] tracking-wider transition-colors ${
              trajectoriesVisible === false ? "text-muted-foreground" : "text-hud"
            }`}
          >
            {trajectoriesVisible === false ? "OFF" : "ON"}
          </button>
        </div>
      )}

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onFocus}
          className="hud-label touch-manipulation flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full border border-hud/35 bg-hud/8 px-3 text-[0.58rem] text-foreground transition-colors hover:border-hud/70 hover:bg-hud/16 hover:text-hud"
        >
          <Crosshair className="size-3 text-hud" />
          Focus
        </button>
        <button
          type="button"
          aria-pressed={following}
          onClick={onToggleFollow}
          className={`hud-label touch-manipulation flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full border px-3 text-[0.58rem] transition-all ${
            following
              ? "border-hud bg-hud/20 text-hud shadow-[0_0_16px_rgba(0,200,255,0.28)]"
              : "border-hud/35 bg-hud/8 text-foreground hover:border-hud/70 hover:bg-hud/16 hover:text-hud"
          }`}
        >
          <Navigation className="size-3 text-hud" />
          {following ? "Following" : "Follow"}
        </button>
      </div>
    </aside>
  );
}
