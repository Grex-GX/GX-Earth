import { Crosshair, Navigation, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import {
  formatAltitude,
  formatCoordinates,
  formatHeading,
  formatSpeed,
  formatVerticalRate,
} from "@/lib/flights/dead-reckoning";
import type { LiveFlightsController } from "@/lib/flights/useLiveFlights";
import type { AircraftTelemetry } from "@/lib/flights/types";

type LiveSnapshotView = AircraftTelemetry & {
  liveLat: number;
  liveLng: number;
};

export function FlightEntityCard({
  selectedIcao,
  flights,
  following,
  compactBar,
  trajectoriesVisible,
  onToggleTrajectories,
  onFocus,
  onToggleFollow,
  onClose,
}: {
  selectedIcao: string;
  flights: LiveFlightsController;
  following: boolean;
  compactBar: boolean;
  trajectoriesVisible?: boolean;
  onToggleTrajectories?: () => void;
  onFocus: () => void;
  onToggleFollow: () => void;
  onClose: () => void;
}): ReactElement | null {
  const [view, setView] = useState<LiveSnapshotView | null>(() =>
    flights.store.getLiveTelemetryByIcao(selectedIcao),
  );

  // Calm 1 Hz readout refresh so HUD telemetry stays live without 60fps React re-renders.
  useEffect(() => {
    const sync = (): void => {
      const next = flights.store.getLiveTelemetryByIcao(selectedIcao);
      if (next !== null) {
        setView(next);
      }
    };
    sync();
    const id = window.setInterval(sync, 1000);
    return () => {
      window.clearInterval(id);
    };
  }, [selectedIcao, flights.store, flights.observedAtMs]);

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

  const title = view.callsign.length > 0 ? view.callsign : view.icao24.toUpperCase();
  const isDemo = flights.status === "demo";
  const isLive = flights.status === "live";
  const badgeText = isDemo
    ? "DEMO"
    : isLive
      ? "LIVE"
      : flights.status === "offline"
        ? "OFFLINE"
        : "CACHED · STALE";
  const badgeDot = isDemo
    ? "bg-amber-300"
    : isLive
      ? "bg-online"
      : flights.status === "offline"
        ? "border border-muted-foreground/60"
        : "bg-amber-400";
  const badgeColor = isDemo
    ? "text-amber-200/95"
    : isLive
      ? "text-online"
      : flights.status === "offline"
        ? "text-muted-foreground"
        : "text-amber-300/90";

  if (compactBar) {
    return (
      <aside
        data-testid="flight-entity-card-compact"
        aria-label={`Selected aircraft ${title}`}
        className="hud-pill pointer-events-auto flex h-10 items-center justify-between gap-2.5 rounded-full px-3.5"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className={`size-1.5 shrink-0 rounded-full ${badgeDot}`} />
          <span className="truncate font-display text-xs tracking-[0.14em] text-foreground">{title}</span>
          <span translate="no" className="notranslate font-mono text-[0.62rem] text-hud">
            {formatAltitude(view.altitudeM, view.onGround)}
          </span>
        </div>
        <button
          type="button"
          aria-label="Close aircraft details"
          onClick={onClose}
          className="flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-hud"
        >
          <X className="size-3.5" />
        </button>
      </aside>
    );
  }

  const fourthCaption = view.squawk.length > 0 ? "SQUAWK" : "VERTICAL";
  const fourthValue =
    view.squawk.length > 0 ? view.squawk : formatVerticalRate(view.verticalRateMps);
  const subtitleParts = [view.icao24.toUpperCase()];
  if (view.originCountry.length > 0) {
    subtitleParts.push(view.originCountry);
  }
  subtitleParts.push(view.category.toUpperCase());

  const trailCount = flights.store.getTrail(selectedIcao).length;
  const flightPhase = view.onGround
    ? "ON GROUND"
    : view.verticalRateMps !== null && view.verticalRateMps > 2
      ? "CLIMBING"
      : view.verticalRateMps !== null && view.verticalRateMps < -2
        ? "DESCENDING"
        : "CRUISE";

  return (
    <aside
      data-testid="flight-entity-card"
      aria-label={`Aircraft ${title}`}
      className="hud-panel pointer-events-auto w-[min(calc(100vw-2rem),19.5rem)] rounded-2xl p-3.5 desktop:w-80 desktop:p-4 landscape-phone:w-56 landscape-phone:p-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="hud-label text-hud">Aircraft</p>
          <span className={`inline-flex items-center gap-1 font-mono text-[0.55rem] ${badgeColor}`}>
            <span className={`size-1.5 rounded-full ${badgeDot}`} />
            <span>{badgeText}</span>
          </span>
        </div>
        <button
          type="button"
          aria-label="Close aircraft details"
          onClick={onClose}
          className="flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-hud/10 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <div className="mt-1.5">
        <h2 className="truncate font-display text-sm tracking-[0.16em] text-foreground desktop:text-base">
          {title}
        </h2>
        <p className="mt-0.5 truncate font-mono text-[0.6rem] tracking-wider text-muted-foreground">
          {subtitleParts.join(" · ")}
        </p>
      </div>

      {/* Strict 2x2 Liquid Glass telemetry grid */}
      <div className="mt-3 grid grid-cols-2 gap-2 landscape-phone:mt-2 landscape-phone:gap-1.5">
        <div className="rounded-xl border border-hud/12 bg-space/45 px-2.5 py-2 landscape-phone:px-2 landscape-phone:py-1.5">
          <p className="hud-label text-[0.52rem]">Altitude</p>
          <p translate="no" className="notranslate mt-0.5 font-mono text-xs text-foreground">
            {formatAltitude(view.altitudeM, view.onGround)}
          </p>
        </div>
        <div className="rounded-xl border border-hud/12 bg-space/45 px-2.5 py-2 landscape-phone:px-2 landscape-phone:py-1.5">
          <p className="hud-label text-[0.52rem]">Ground speed</p>
          <p translate="no" className="notranslate mt-0.5 font-mono text-xs text-foreground">
            {formatSpeed(view.speedMps)}
          </p>
        </div>
        <div className="rounded-xl border border-hud/12 bg-space/45 px-2.5 py-2 landscape-phone:px-2 landscape-phone:py-1.5">
          <p className="hud-label text-[0.52rem]">Heading</p>
          <p translate="no" className="notranslate mt-0.5 font-mono text-xs text-foreground">
            {formatHeading(view.headingDeg)}
          </p>
        </div>
        <div className="rounded-xl border border-hud/12 bg-space/45 px-2.5 py-2 landscape-phone:px-2 landscape-phone:py-1.5">
          <p className="hud-label text-[0.52rem]">{fourthCaption}</p>
          <p translate="no" className="notranslate mt-0.5 font-mono text-xs text-foreground">
            {fourthValue}
          </p>
        </div>
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <p
          translate="no"
          className="notranslate truncate font-mono text-[0.58rem] tracking-wider text-muted-foreground/80"
        >
          {formatCoordinates(view.liveLat, view.liveLng)}
        </p>
        <span className="shrink-0 font-mono text-[0.54rem] tracking-wider text-hud/85">
          {`${flightPhase} · ${String(trailCount)} pts`}
        </span>
      </div>

      {onToggleTrajectories === undefined ? null : (
        <div className="mt-2 flex items-center justify-between rounded-xl border border-hud/12 bg-space/45 px-2.5 py-1.5">
          <span className="hud-label text-[0.52rem]">Flight trajectory</span>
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

      <div className="mt-3 flex items-center gap-2 landscape-phone:mt-2">
        <button
          type="button"
          onClick={onFocus}
          className="hud-label touch-manipulation flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full border border-hud/35 bg-hud/8 px-3 text-[0.58rem] text-foreground transition-colors hover:border-hud/70 hover:bg-hud/16 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud"
        >
          <Crosshair className="size-3 text-hud" />
          Focus
        </button>
        <button
          type="button"
          aria-pressed={following}
          onClick={onToggleFollow}
          className={`hud-label touch-manipulation flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full border px-3 text-[0.58rem] transition-all focus-visible:outline-2 focus-visible:outline-hud ${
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
