import { ChevronDown, ChevronUp, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import type { ReactElement } from "react";

import {
  MAX_DEMO_AIRCRAFT_SETTING,
  MAX_DEMO_ROCKETS_SETTING,
  MAX_DEMO_SATELLITES_SETTING,
} from "@/lib/settings/config-store";
import type { AppSettingsController } from "@/lib/settings/config-store";

type ConfigTab = "lighting" | "density";

function RangeRow({
  label,
  valueText,
  min,
  max,
  step,
  value,
  testId,
  onChange,
}: {
  label: string;
  valueText: string;
  min: number;
  max: number;
  step: number;
  value: number;
  testId: string;
  onChange: (next: number) => void;
}): ReactElement {
  return (
    <label className="block space-y-1">
      <span className="flex items-center justify-between gap-2">
        <span className="hud-label text-[0.52rem]">{label}</span>
        <span translate="no" className="notranslate font-mono text-[0.56rem] text-hud">
          {valueText}
        </span>
      </span>
      <input
        type="range"
        data-testid={testId}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => {
          onChange(Number(event.target.value));
        }}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-space/80 accent-cyan-400"
      />
    </label>
  );
}

function ToggleChip({
  label,
  checked,
  testId,
  onToggle,
}: {
  label: string;
  checked: boolean;
  testId: string;
  onToggle: () => void;
}): ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      data-testid={testId}
      onClick={onToggle}
      className={`rounded-full border px-2.5 py-1 font-mono text-[0.52rem] tracking-wider transition-colors ${
        checked
          ? "border-hud/55 bg-hud/15 text-hud"
          : "border-hud/15 bg-space/50 text-muted-foreground hover:border-hud/35"
      }`}
    >
      {`${label}: ${checked ? "ON" : "OFF"}`}
    </button>
  );
}

export function ConfigDrawer({
  open,
  onToggleOpen,
  controller,
  direction = "up",
}: {
  open: boolean;
  onToggleOpen: () => void;
  controller: AppSettingsController;
  direction?: "up" | "down";
}): ReactElement {
  const [tab, setTab] = useState<ConfigTab>("lighting");
  const { settings, toggleLayer, setDemoSetting, setLightingSetting, resetDefaults } = controller;
  const isDemo = settings.dataMode === "demo";

  return (
    <div className="pointer-events-auto relative">
      <button
        type="button"
        data-testid="config-toggle-pill"
        aria-expanded={open}
        aria-controls="gx-config-drawer"
        onClick={onToggleOpen}
        className={`hud-label hud-pill touch-manipulation flex h-8 items-center gap-1.5 rounded-full px-3 text-[0.6rem] text-foreground/90 transition-all duration-200 hover:border-hud/60 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud desktop:h-10 desktop:gap-2 desktop:px-4 desktop:text-[0.65rem] landscape-phone:h-8 landscape-phone:px-3 ${
          open ? "border-hud/45" : ""
        }`}
      >
        <SlidersHorizontal className="size-3.5 text-hud" />
        <span>Config</span>
        {open ? (
          <ChevronDown className="size-3 text-muted-foreground" />
        ) : (
          <ChevronUp className="size-3 text-muted-foreground" />
        )}
      </button>

      {open ? (
        <section
          id="gx-config-drawer"
          aria-label="System configuration"
          className={`hud-panel absolute z-30 max-h-[min(70vh,29rem)] w-[min(calc(100vw-2rem),18.5rem)] overflow-y-auto rounded-2xl p-3 desktop:w-80 desktop:p-3.5 ${
            direction === "up"
              ? "bottom-11 left-0 desktop:bottom-12 landscape-phone:bottom-10"
              : "left-1/2 top-10 -translate-x-1/2"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="hud-label text-hud">Configuration</p>
            <button
              type="button"
              data-testid="config-reset-btn"
              onClick={resetDefaults}
              className="inline-flex items-center gap-1 rounded-full border border-hud/25 bg-space/50 px-2 py-0.5 font-mono text-[0.52rem] text-muted-foreground transition-colors hover:border-hud/60 hover:text-hud"
            >
              <RotateCcw className="size-2.5" />
              Reset
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Configuration sections"
            className="mt-2.5 grid grid-cols-2 gap-1 rounded-full border border-hud/20 bg-space/60 p-0.5 font-mono text-[0.54rem]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "lighting"}
              onClick={() => {
                setTab("lighting");
              }}
              className={`rounded-full px-2 py-1 transition-colors ${
                tab === "lighting" ? "bg-hud/20 text-hud" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              EARTH &amp; GLOW
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "density"}
              onClick={() => {
                setTab("density");
              }}
              className={`rounded-full px-2 py-1 transition-colors ${
                tab === "density"
                  ? "bg-amber-400/20 text-amber-200"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              DEMO DENSITY
            </button>
          </div>

          {tab === "lighting" ? (
            <div className="mt-3 space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                <ToggleChip
                  label="Cities"
                  checked={settings.layers.cityLights}
                  testId="config-toggle-cities"
                  onToggle={() => {
                    toggleLayer("cityLights");
                  }}
                />
                <ToggleChip
                  label="Borders"
                  checked={settings.layers.borders}
                  testId="config-toggle-borders"
                  onToggle={() => {
                    toggleLayer("borders");
                  }}
                />
                <ToggleChip
                  label="Trails"
                  checked={settings.layers.trajectories}
                  testId="config-toggle-trails"
                  onToggle={() => {
                    toggleLayer("trajectories");
                  }}
                />
              </div>

              <RangeRow
                label="City light intensity"
                valueText={`${String(Math.round(settings.lighting.cityIntensity * 100))}%`}
                min={0}
                max={2}
                step={0.05}
                value={settings.lighting.cityIntensity}
                testId="slider-city-intensity"
                onChange={(v) => {
                  setLightingSetting("cityIntensity", v);
                }}
              />
              <RangeRow
                label="City light opacity"
                valueText={`${String(Math.round(settings.lighting.cityOpacity * 100))}%`}
                min={0}
                max={1.5}
                step={0.05}
                value={settings.lighting.cityOpacity}
                testId="slider-city-opacity"
                onChange={(v) => {
                  setLightingSetting("cityOpacity", v);
                }}
              />
              <RangeRow
                label="Border opacity"
                valueText={`${String(Math.round(settings.lighting.borderOpacity * 100))}%`}
                min={0}
                max={1.5}
                step={0.05}
                value={settings.lighting.borderOpacity}
                testId="slider-border-opacity"
                onChange={(v) => {
                  setLightingSetting("borderOpacity", v);
                }}
              />
              <RangeRow
                label="Atmosphere glow"
                valueText={`${String(Math.round(settings.lighting.atmosphereGlow * 100))}%`}
                min={0}
                max={2}
                step={0.05}
                value={settings.lighting.atmosphereGlow}
                testId="slider-atmosphere-glow"
                onChange={(v) => {
                  setLightingSetting("atmosphereGlow", v);
                }}
              />
              <RangeRow
                label="Trajectory opacity"
                valueText={`${String(Math.round(settings.lighting.trajectoryOpacity * 100))}%`}
                min={0}
                max={1.5}
                step={0.05}
                value={settings.lighting.trajectoryOpacity}
                testId="slider-trajectory-opacity"
                onChange={(v) => {
                  setLightingSetting("trajectoryOpacity", v);
                }}
              />
              <RangeRow
                label="Scene brightness"
                valueText={`${String(Math.round(settings.lighting.sceneBrightness * 100))}%`}
                min={0.5}
                max={1.6}
                step={0.05}
                value={settings.lighting.sceneBrightness}
                testId="slider-scene-brightness"
                onChange={(v) => {
                  setLightingSetting("sceneBrightness", v);
                }}
              />
            </div>
          ) : (
            <div className="mt-3 space-y-2.5">
              <p className="rounded-xl border border-amber-300/20 bg-amber-400/5 px-2.5 py-1.5 text-[0.6rem] leading-4 text-muted-foreground">
                {isDemo
                  ? "DEMO mode active: sliders scale live synthetic pools without recreating existing entities."
                  : "REAL mode active: density sliders apply only to DEMO mode (cable density applies anytime). Real provider data is never fabricated."}
              </p>

              <RangeRow
                label="Aircraft (DEMO)"
                valueText={settings.demo.aircraftCount.toLocaleString("en-US")}
                min={0}
                max={MAX_DEMO_AIRCRAFT_SETTING}
                step={20}
                value={settings.demo.aircraftCount}
                testId="slider-demo-aircraft"
                onChange={(v) => {
                  setDemoSetting("aircraftCount", v);
                }}
              />
              <RangeRow
                label="Satellites (DEMO)"
                valueText={settings.demo.satelliteCount.toLocaleString("en-US")}
                min={0}
                max={MAX_DEMO_SATELLITES_SETTING}
                step={10}
                value={settings.demo.satelliteCount}
                testId="slider-demo-satellites"
                onChange={(v) => {
                  setDemoSetting("satelliteCount", v);
                }}
              />
              <RangeRow
                label="Rockets / Launches (DEMO)"
                valueText={String(settings.demo.rocketCount)}
                min={0}
                max={MAX_DEMO_ROCKETS_SETTING}
                step={1}
                value={settings.demo.rocketCount}
                testId="slider-demo-rockets"
                onChange={(v) => {
                  setDemoSetting("rocketCount", v);
                }}
              />
              <RangeRow
                label="Submarine cables density"
                valueText={`${String(settings.demo.cableDensity)}%`}
                min={0}
                max={100}
                step={10}
                value={settings.demo.cableDensity}
                testId="slider-cable-density"
                onChange={(v) => {
                  setDemoSetting("cableDensity", v);
                }}
              />
            </div>
          )}

          <p className="mt-3 border-t border-hud/12 pt-2 text-[0.58rem] text-muted-foreground/75">
            Settings persist locally · Shortcuts: L layers · C config · F focus
          </p>
        </section>
      ) : null}
    </div>
  );
}
