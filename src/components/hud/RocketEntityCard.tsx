import { Crosshair, Navigation, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import { formatCoordinates } from "@/lib/flights/dead-reckoning";
import { computeRocketFlightState } from "@/lib/rockets/trajectory";
import type { RocketLaunchRecord } from "@/lib/rockets/types";
import type { LiveLaunchesController } from "@/lib/rockets/useLiveLaunches";

function formatMissionClock(missionSec: number, eventKind: RocketLaunchRecord["eventKind"]): string {
  if (eventKind === "historical") {
    return "COMPLETED";
  }
  const sign = missionSec < 0 ? "T-" : "T+";
  const abs = Math.abs(Math.round(missionSec));
  const hrs = Math.floor(abs / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const secs = abs % 60;
  if (hrs > 0) {
    return `${sign}${String(hrs)}h ${String(mins).padStart(2, "0")}m`;
  }
  return `${sign}${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function RocketEntityCard({
  selectedId,
  launches,
  following,
  onFocusPad,
  onToggleFollow,
  onClose,
}: {
  selectedId: string;
  launches: LiveLaunchesController;
  following: boolean;
  onFocusPad: (lat: number, lng: number) => void;
  onToggleFollow: () => void;
  onClose: () => void;
}): ReactElement | null {
  const launch = launches.launches.find((item) => item.id === selectedId) ?? null;
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(id);
    };
  }, [selectedId]);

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

  if (launch === null) {
    return null;
  }

  const flight = computeRocketFlightState(launch, nowMs);
  const isDemo = launches.status === "demo" || launch.eventKind === "simulated";
  const badgeText = isDemo
    ? `DEMO · ${launch.eventKind.toUpperCase()}`
    : launch.eventKind.toUpperCase();
  const badgeDot = isDemo
    ? "bg-amber-300"
    : launch.eventKind === "active"
      ? "bg-online"
      : "bg-hud";
  const badgeColor = isDemo
    ? "text-amber-200/95"
    : launch.eventKind === "active"
      ? "text-online"
      : "text-hud";

  return (
    <aside
      data-testid="rocket-entity-card"
      aria-label={`Launch ${launch.name}`}
      className="hud-panel pointer-events-auto w-[min(calc(100vw-2rem),19.5rem)] rounded-2xl p-3.5 desktop:w-80 desktop:p-4 landscape-phone:w-56 landscape-phone:p-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <p className="hud-label text-hud">Launch</p>
          <span className={`inline-flex items-center gap-1 font-mono text-[0.55rem] ${badgeColor}`}>
            <span className={`size-1.5 rounded-full ${badgeDot}`} />
            <span>{badgeText}</span>
          </span>
        </div>
        <button
          type="button"
          aria-label="Close launch details"
          onClick={onClose}
          className="flex size-6 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-hud/10 hover:text-hud"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <div className="mt-1.5">
        <h2 className="truncate font-display text-sm tracking-[0.12em] text-foreground desktop:text-base">
          {launch.name}
        </h2>
        <p className="mt-0.5 truncate font-mono text-[0.6rem] tracking-wider text-muted-foreground">
          {`${launch.vehicle} · ${launch.padName}`}
        </p>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-hud/12 bg-space/45 px-2.5 py-2">
          <p className="hud-label text-[0.52rem]">Stage</p>
          <p translate="no" className="notranslate mt-0.5 truncate font-mono text-xs text-foreground">
            {flight.stageLabel}
          </p>
        </div>
        <div className="rounded-xl border border-hud/12 bg-space/45 px-2.5 py-2">
          <p className="hud-label text-[0.52rem]">Mission</p>
          <p translate="no" className="notranslate mt-0.5 font-mono text-xs text-foreground">
            {formatMissionClock(flight.missionSec, launch.eventKind)}
          </p>
        </div>
        <div className="rounded-xl border border-hud/12 bg-space/45 px-2.5 py-2">
          <p className="hud-label text-[0.52rem]">Altitude</p>
          <p translate="no" className="notranslate mt-0.5 font-mono text-xs text-foreground">
            {`${Math.round(flight.altitudeKm)} km`}
          </p>
        </div>
        <div className="rounded-xl border border-hud/12 bg-space/45 px-2.5 py-2">
          <p className="hud-label text-[0.52rem]">Target Orbit</p>
          <p translate="no" className="notranslate mt-0.5 truncate font-mono text-xs text-foreground">
            {launch.targetOrbit}
          </p>
        </div>
      </div>

      {/* Ascent stage progress bar */}
      <div className="mt-2.5">
        <div className="flex items-center justify-between font-mono text-[0.5rem] tracking-wider text-muted-foreground">
          <span>PAD</span>
          <span>MAX-Q</span>
          <span>MECO</span>
          <span>SECO</span>
        </div>
        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-space/70">
          <div
            className="h-full rounded-full bg-gradient-to-r from-hud via-electric to-amber-300 transition-[width] duration-700"
            style={{ width: `${String(Math.round(Math.max(0, Math.min(1, flight.progress)) * 100))}%` }}
          />
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <p
          translate="no"
          className="notranslate truncate font-mono text-[0.56rem] tracking-wider text-muted-foreground/80"
        >
          {`${launch.agency} · Az ${String(Math.round(launch.azimuthDeg))}°`}
        </p>
        <span translate="no" className="notranslate shrink-0 font-mono text-[0.56rem] text-hud">
          {`${flight.velocityKmS.toFixed(2)} km/s`}
        </span>
      </div>

      <p
        translate="no"
        className="notranslate mt-1 truncate font-mono text-[0.56rem] tracking-wider text-muted-foreground/75"
      >
        {formatCoordinates(flight.latDeg, flight.lngDeg)}
      </p>

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            onFocusPad(launch.padLat, launch.padLng);
          }}
          className="hud-label touch-manipulation flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full border border-hud/35 bg-hud/8 px-3 text-[0.58rem] text-foreground transition-colors hover:border-hud/70 hover:bg-hud/16 hover:text-hud"
        >
          <Crosshair className="size-3 text-hud" />
          Focus Pad
        </button>
        {flight.isInFlight ? (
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
            {following ? "Tracking" : "Track Ascent"}
          </button>
        ) : null}
      </div>
    </aside>
  );
}
