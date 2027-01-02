import {
  Check,
  ChevronDown,
  ChevronUp,
  GripHorizontal,
  Pause,
  Play,
  RotateCcw,
  Save,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

import { getTranslations } from "@/lib/i18n/translations";
import {
  isValidHexColor,
  MAX_DEMO_AIRCRAFT_SETTING,
  MAX_DEMO_CABLES_SETTING,
  MAX_DEMO_ROCKETS_SETTING,
  MAX_DEMO_SATELLITES_SETTING,
  MAX_MARKER_SCALE,
  MAX_ROTATION_SPEED_PERCENT,
  MIN_MARKER_SCALE,
  MIN_ROTATION_SPEED_PERCENT,
} from "@/lib/settings/config-store";
import type {
  AppLanguage,
  AppSettingsController,
  ColorSettings,
  PanelId,
  TransparencyPresetId,
} from "@/lib/settings/config-store";
import { DraggablePanel } from "./DraggablePanel";

type SettingsTab = "general" | "appearance" | "demo";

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

function SwitchRow({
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
      className="flex w-full items-center justify-between gap-2 rounded-xl border border-hud/12 bg-space/45 px-2.5 py-2 text-left transition-colors hover:border-hud/35"
    >
      <span className="text-[0.66rem] text-foreground/90">{label}</span>
      <span
        className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full border transition-colors ${
          checked ? "border-hud bg-hud/25" : "border-hud/20 bg-space/70"
        }`}
      >
        <span
          className={`inline-block size-2.5 rounded-full transition-transform ${
            checked ? "translate-x-3.5 bg-hud shadow-glow" : "translate-x-0.5 bg-muted-foreground/60"
          }`}
        />
      </span>
    </button>
  );
}

function ColorRow({
  label,
  value,
  testId,
  onChange,
}: {
  label: string;
  value: string;
  testId: string;
  onChange: (hex: string) => void;
}): ReactElement {
  const [draft, setDraft] = useState(value);

  useEffect(() => {
    setDraft(value);
  }, [value]);

  const handleHexChange = (next: string): void => {
    setDraft(next);
    if (isValidHexColor(next)) {
      onChange(next);
    }
  };

  return (
    <div className="flex items-center justify-between gap-2 rounded-lg border border-hud/10 bg-space/40 px-2 py-1">
      <span className="truncate text-[0.62rem] text-foreground/85">{label}</span>
      <div className="flex shrink-0 items-center gap-1.5">
        <input
          type="text"
          aria-label={`${label} hex`}
          data-testid={`${testId}-hex`}
          value={draft}
          maxLength={7}
          onChange={(event) => {
            handleHexChange(event.target.value);
          }}
          onBlur={() => {
            if (!isValidHexColor(draft)) {
              setDraft(value);
            }
          }}
          className="w-[4.25rem] rounded border border-hud/20 bg-space/80 px-1.5 py-0.5 font-mono text-[0.58rem] uppercase text-hud focus:border-hud focus:outline-none"
        />
        <input
          type="color"
          aria-label={`${label} color picker`}
          data-testid={testId}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          className="h-5 w-6 cursor-pointer rounded border border-hud/25 bg-transparent p-0"
        />
      </div>
    </div>
  );
}

const LANGUAGE_OPTIONS: ReadonlyArray<{ code: AppLanguage; label: string }> = [
  { code: "en", label: "EN" },
  { code: "es", label: "ES" },
  { code: "zh", label: "中文" },
];

export function SettingsDrawer({
  open,
  onToggleOpen,
  controller,
  panelZIndex,
  onFocusPanel,
  sideBySideWithLayers = false,
  direction = "up",
}: {
  open: boolean;
  onToggleOpen: () => void;
  controller: AppSettingsController;
  panelZIndex?: number | undefined;
  onFocusPanel?: ((panelId: PanelId) => void) | undefined;
  sideBySideWithLayers?: boolean;
  direction?: "up" | "down";
}): ReactElement {
  const [tab, setTab] = useState<SettingsTab>("appearance");
  const [justSaved, setJustSaved] = useState(false);
  const savedTimerRef = useRef<number | null>(null);
  const {
    settings,
    rotationPaused,
    setLanguage,
    setDefaultDataMode,
    setRotationAutoRotate,
    setRotationSpeed,
    setRotationDirection,
    toggleRotationPaused,
    resetRotation,
    toggleLayer,
    setDemoSetting,
    setLightingSetting,
    setTransparencyProfile,
    setTransparencySetting,
    setMarkerSizeSetting,
    setColorSetting,
    setHandTrackingPreference,
    setInterfacePreference,
    setPanelOffset,
    setDeveloperSetting,
    saveUserDefaults,
    resetLighting,
    resetTransparency,
    resetMarkerSizes,
    resetColors,
    resetLayout,
    resetDefaults,
  } = controller;
  const t = getTranslations(settings.language);
  const isDemo = settings.dataMode === "demo";

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
        savedTimerRef.current = null;
      }
    };
  }, []);

  const handleSave = (): void => {
    saveUserDefaults();
    setJustSaved(true);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      setJustSaved(false);
      savedTimerRef.current = null;
    }, 2200);
  };

  const handleResetAll = (): void => {
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
      savedTimerRef.current = null;
    }
    setJustSaved(false);
    resetDefaults();
  };

  const transparencyProfiles: ReadonlyArray<{ id: TransparencyPresetId; label: string }> = [
    { id: "depth", label: t.settings.profileDepth },
    { id: "holographic", label: t.settings.profileHolographic },
    { id: "xray", label: t.settings.profileXray },
  ];

  const colorEntries: ReadonlyArray<{ key: keyof ColorSettings; label: string; testId: string }> = [
    { key: "aircraft", label: t.settings.colorAircraft, testId: "color-aircraft" },
    { key: "satellites", label: t.settings.colorSatellites, testId: "color-satellites" },
    { key: "rockets", label: t.settings.colorRockets, testId: "color-rockets" },
    { key: "cables", label: t.settings.colorCables, testId: "color-cables" },
    { key: "cityLights", label: t.settings.colorCities, testId: "color-cities" },
    { key: "trajectories", label: t.settings.colorTrajectories, testId: "color-trajectories" },
    { key: "borders", label: t.settings.colorBorders, testId: "color-borders" },
    { key: "atmosphere", label: t.settings.colorAtmosphere, testId: "color-atmosphere" },
  ];

  return (
    <div className="pointer-events-auto relative">
      <button
        type="button"
        data-testid="settings-toggle-pill"
        aria-expanded={open}
        aria-controls="gx-settings-drawer"
        onClick={onToggleOpen}
        className={`hud-label hud-pill touch-manipulation flex h-8 items-center gap-1.5 rounded-full px-3 text-[0.6rem] text-foreground/90 transition-all duration-200 hover:border-hud/60 hover:text-hud focus-visible:outline-2 focus-visible:outline-hud desktop:h-10 desktop:gap-2 desktop:px-4 desktop:text-[0.65rem] landscape-phone:h-8 landscape-phone:px-3 ${
          open ? "border-hud/45" : ""
        }`}
      >
        <SlidersHorizontal className="size-3.5 text-hud" />
        <span>{t.nav.settings}</span>
        {open ? (
          <ChevronDown className="size-3 text-muted-foreground" />
        ) : (
          <ChevronUp className="size-3 text-muted-foreground" />
        )}
      </button>

      {open ? (
        <DraggablePanel
          panelId="settings"
          offset={settings.panelLayout.settings}
          zIndex={panelZIndex}
          onFocus={onFocusPanel}
          onOffsetChange={setPanelOffset}
          className={`absolute z-30 ${
            direction === "up"
              ? sideBySideWithLayers && settings.panelLayout.settings === null
                ? "bottom-11 left-0 desktop:bottom-12 min-[1024px]:left-48 landscape-phone:bottom-10"
                : "bottom-11 left-0 desktop:bottom-12 landscape-phone:bottom-10"
              : "left-1/2 top-10 -translate-x-1/2"
          }`}
        >
          <section
            id="gx-settings-drawer"
            aria-label={t.settings.title}
            className="hud-panel max-h-[min(74vh,34rem)] w-[min(calc(100vw-2rem),20.5rem)] overflow-y-auto rounded-2xl p-3 desktop:w-[21.5rem] desktop:p-3.5"
          >
            <div
              data-drag-handle="true"
              title={t.nav.dragPanel}
              className="flex cursor-grab items-center justify-between gap-2 active:cursor-grabbing"
            >
              <div className="flex items-center gap-1.5">
                <GripHorizontal className="size-3.5 text-hud/60" />
                <p className="hud-label text-hud">{t.settings.title}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="settings-save-btn"
                  aria-live="polite"
                  onClick={handleSave}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[0.52rem] transition-colors ${
                    justSaved
                      ? "border-emerald-400/60 bg-emerald-400/15 text-emerald-300"
                      : "border-hud/45 bg-hud/15 text-hud hover:border-hud hover:bg-hud/25"
                  }`}
                >
                  {justSaved ? (
                    <Check className="size-2.5" />
                  ) : (
                    <Save className="size-2.5" />
                  )}
                  {justSaved ? t.nav.saved : t.nav.save}
                </button>
                <button
                  type="button"
                  data-testid="settings-reset-btn"
                  onClick={handleResetAll}
                  className="inline-flex items-center gap-1 rounded-full border border-hud/25 bg-space/50 px-2 py-0.5 font-mono text-[0.52rem] text-muted-foreground transition-colors hover:border-hud/60 hover:text-hud"
                >
                  <RotateCcw className="size-2.5" />
                  {t.nav.reset}
                </button>
                <button
                  type="button"
                  data-testid="settings-close-btn"
                  aria-label={t.nav.close}
                  onClick={onToggleOpen}
                  className="flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-hud/10 hover:text-hud"
                >
                  <X className="size-3" />
                </button>
              </div>
            </div>

            <div
              role="tablist"
              aria-label={t.settings.title}
              className="mt-2.5 grid grid-cols-3 gap-1 rounded-full border border-hud/20 bg-space/60 p-0.5 font-mono text-[0.52rem]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === "general"}
                data-testid="settings-tab-general"
                onClick={() => {
                  setTab("general");
                }}
                className={`rounded-full px-1.5 py-1 transition-colors ${
                  tab === "general" ? "bg-hud/20 text-hud" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.settings.tabGeneral}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "appearance"}
                data-testid="settings-tab-appearance"
                onClick={() => {
                  setTab("appearance");
                }}
                className={`rounded-full px-1.5 py-1 transition-colors ${
                  tab === "appearance" ? "bg-hud/20 text-hud" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.settings.tabAppearance}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "demo"}
                data-testid="settings-tab-demo"
                onClick={() => {
                  setTab("demo");
                }}
                className={`rounded-full px-1.5 py-1 transition-colors ${
                  tab === "demo"
                    ? "bg-amber-400/20 text-amber-200"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.settings.tabDemo}
              </button>
            </div>

            {tab === "general" ? (
              <div className="mt-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="hud-label text-[0.52rem]">{t.settings.language}</span>
                  <div
                    role="group"
                    aria-label={t.settings.language}
                    className="inline-flex rounded-full border border-hud/25 bg-space/60 p-0.5 font-mono text-[0.54rem]"
                  >
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        data-testid={`lang-btn-${opt.code}`}
                        aria-pressed={settings.language === opt.code}
                        onClick={() => {
                          setLanguage(opt.code);
                        }}
                        className={`rounded-full px-2 py-0.5 transition-colors ${
                          settings.language === opt.code
                            ? "bg-hud/25 text-hud"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="hud-label text-[0.52rem]">{t.settings.defaultDataMode}</span>
                  <div className="inline-flex rounded-full border border-hud/25 bg-space/60 p-0.5 font-mono text-[0.54rem]">
                    <button
                      type="button"
                      data-testid="default-mode-real"
                      aria-pressed={settings.defaultDataMode === "real"}
                      onClick={() => {
                        setDefaultDataMode("real");
                      }}
                      className={`rounded-full px-2 py-0.5 transition-colors ${
                        settings.defaultDataMode === "real"
                          ? "bg-hud/25 text-hud"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {t.layers.realMode}
                    </button>
                    <button
                      type="button"
                      data-testid="default-mode-demo"
                      aria-pressed={settings.defaultDataMode === "demo"}
                      onClick={() => {
                        setDefaultDataMode("demo");
                      }}
                      className={`rounded-full px-2 py-0.5 transition-colors ${
                        settings.defaultDataMode === "demo"
                          ? "bg-amber-400/20 text-amber-200"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {t.layers.demoMode}
                    </button>
                  </div>
                </div>

                <div className="space-y-2 border-t border-hud/12 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="hud-label text-[0.5rem]">{t.settings.rotationSection}</p>
                    <button
                      type="button"
                      data-testid="reset-rotation-btn"
                      onClick={resetRotation}
                      className="font-mono text-[0.5rem] text-muted-foreground transition-colors hover:text-hud"
                    >
                      {t.settings.resetRotation}
                    </button>
                  </div>
                  <SwitchRow
                    label={t.settings.autoRotation}
                    checked={settings.rotation.autoRotate}
                    testId="toggle-auto-rotation"
                    onToggle={() => {
                      setRotationAutoRotate(!settings.rotation.autoRotate);
                    }}
                  />
                  <RangeRow
                    label={t.settings.rotationSpeed}
                    valueText={`${String(settings.rotation.speedPercent)}%`}
                    min={MIN_ROTATION_SPEED_PERCENT}
                    max={MAX_ROTATION_SPEED_PERCENT}
                    step={5}
                    value={settings.rotation.speedPercent}
                    testId="slider-rotation-speed"
                    onChange={setRotationSpeed}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="hud-label text-[0.5rem]">
                      {t.settings.rotationDirection}
                    </span>
                    <div
                      role="group"
                      aria-label={t.settings.rotationDirection}
                      className="inline-flex rounded-full border border-hud/25 bg-space/60 p-0.5 font-mono text-[0.5rem]"
                    >
                      <button
                        type="button"
                        data-testid="rotation-dir-ccw"
                        aria-pressed={settings.rotation.direction === "counterclockwise"}
                        onClick={() => {
                          setRotationDirection("counterclockwise");
                        }}
                        className={`rounded-full px-2 py-0.5 transition-colors ${
                          settings.rotation.direction === "counterclockwise"
                            ? "bg-hud/25 text-hud"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {t.settings.directionCounterclockwise}
                      </button>
                      <button
                        type="button"
                        data-testid="rotation-dir-cw"
                        aria-pressed={settings.rotation.direction === "clockwise"}
                        onClick={() => {
                          setRotationDirection("clockwise");
                        }}
                        className={`rounded-full px-2 py-0.5 transition-colors ${
                          settings.rotation.direction === "clockwise"
                            ? "bg-hud/25 text-hud"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {t.settings.directionClockwise}
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="toggle-pause-rotation"
                    aria-pressed={rotationPaused}
                    disabled={!settings.rotation.autoRotate || settings.rotation.speedPercent === 0}
                    onClick={toggleRotationPaused}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 font-mono text-[0.54rem] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      rotationPaused
                        ? "border-amber-300/50 bg-amber-400/15 text-amber-200 hover:border-amber-300"
                        : "border-hud/20 bg-space/50 text-foreground/85 hover:border-hud/55 hover:text-hud"
                    }`}
                  >
                    {rotationPaused ? <Play className="size-3" /> : <Pause className="size-3" />}
                    <span>
                      {rotationPaused ? t.settings.resumeRotation : t.settings.pauseRotation}
                    </span>
                  </button>
                </div>

                <div className="space-y-1.5 border-t border-hud/12 pt-2">
                  <p className="hud-label text-[0.5rem]">{t.settings.handTrackingSection}</p>
                  <SwitchRow
                    label={t.settings.autoExpandPanel}
                    checked={settings.preferences.handTracking.autoExpandPanel}
                    testId="pref-auto-expand-hand"
                    onToggle={() => {
                      setHandTrackingPreference(
                        "autoExpandPanel",
                        !settings.preferences.handTracking.autoExpandPanel,
                      );
                    }}
                  />
                  <SwitchRow
                    label={t.settings.showReticle}
                    checked={settings.preferences.handTracking.showReticle}
                    testId="pref-show-reticle"
                    onToggle={() => {
                      setHandTrackingPreference(
                        "showReticle",
                        !settings.preferences.handTracking.showReticle,
                      );
                    }}
                  />
                </div>

                <div className="space-y-1.5 border-t border-hud/12 pt-2">
                  <p className="hud-label text-[0.5rem]">{t.settings.interfaceSection}</p>
                  <SwitchRow
                    label={t.settings.showHoverTooltips}
                    checked={settings.preferences.interface.showHoverTooltips}
                    testId="pref-hover-tooltips"
                    onToggle={() => {
                      setInterfacePreference(
                        "showHoverTooltips",
                        !settings.preferences.interface.showHoverTooltips,
                      );
                    }}
                  />
                  <SwitchRow
                    label={t.settings.enableShortcuts}
                    checked={settings.preferences.interface.enableShortcuts}
                    testId="pref-enable-shortcuts"
                    onToggle={() => {
                      setInterfacePreference(
                        "enableShortcuts",
                        !settings.preferences.interface.enableShortcuts,
                      );
                    }}
                  />
                </div>

                <div className="space-y-1.5 border-t border-hud/12 pt-2">
                  <p className="hud-label text-[0.5rem] text-amber-300/85">
                    {t.settings.developerSection}
                  </p>
                  <SwitchRow
                    label={t.settings.developerMode}
                    checked={settings.developer.enabled}
                    testId="toggle-developer-mode"
                    onToggle={() => {
                      setDeveloperSetting("enabled", !settings.developer.enabled);
                    }}
                  />
                  <p className="text-[0.58rem] leading-4 text-muted-foreground">
                    {t.settings.developerHint}
                  </p>
                </div>

                <div className="flex items-center gap-2 border-t border-hud/12 pt-2">
                  <button
                    type="button"
                    data-testid="reset-layout-btn"
                    onClick={resetLayout}
                    className="flex-1 rounded-full border border-hud/25 bg-space/55 px-2.5 py-1.5 font-mono text-[0.54rem] text-foreground/85 transition-colors hover:border-hud/60 hover:text-hud"
                  >
                    {t.settings.resetLayout}
                  </button>
                  <button
                    type="button"
                    data-testid="reset-all-btn"
                    onClick={handleResetAll}
                    className="flex-1 rounded-full border border-hud/25 bg-space/55 px-2.5 py-1.5 font-mono text-[0.54rem] text-foreground/85 transition-colors hover:border-hud/60 hover:text-hud"
                  >
                    {t.settings.resetAll}
                  </button>
                </div>
              </div>
            ) : null}

            {tab === "appearance" ? (
              <div className="mt-3 space-y-2.5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <p className="hud-label text-[0.5rem]">{t.settings.transparencySection}</p>
                      {settings.transparency.profile === "custom" ? (
                        <span className="rounded-full border border-hud/25 bg-hud/10 px-1.5 py-0.5 font-mono text-[0.46rem] uppercase text-hud">
                          {t.settings.profileCustom}
                        </span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      data-testid="reset-transparency-btn"
                      onClick={resetTransparency}
                      className="font-mono text-[0.5rem] text-muted-foreground transition-colors hover:text-hud"
                    >
                      {t.settings.resetTransparency}
                    </button>
                  </div>

                  <div
                    role="group"
                    aria-label={t.settings.transparencySection}
                    className="grid grid-cols-3 gap-1 rounded-full border border-hud/20 bg-space/60 p-0.5 font-mono text-[0.48rem]"
                  >
                    {transparencyProfiles.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`transparency-profile-${preset.id}`}
                        aria-pressed={settings.transparency.profile === preset.id}
                        onClick={() => {
                          setTransparencyProfile(preset.id);
                        }}
                        className={`rounded-full px-1 py-1 tracking-wider transition-colors ${
                          settings.transparency.profile === preset.id
                            ? "bg-hud/25 text-hud"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <RangeRow
                    label={t.settings.earthOceanOpacity}
                    valueText={`${String(Math.round(settings.transparency.earthOceanOpacity * 100))}%`}
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.transparency.earthOceanOpacity}
                    testId="slider-earth-ocean-opacity"
                    onChange={(v) => {
                      setTransparencySetting("earthOceanOpacity", v);
                    }}
                  />
                  <RangeRow
                    label={t.settings.earthContinentOpacity}
                    valueText={`${String(Math.round(settings.transparency.earthContinentOpacity * 100))}%`}
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.transparency.earthContinentOpacity}
                    testId="slider-earth-continent-opacity"
                    onChange={(v) => {
                      setTransparencySetting("earthContinentOpacity", v);
                    }}
                  />
                  <RangeRow
                    label={t.settings.rearAircraftOpacity}
                    valueText={`${String(Math.round(settings.transparency.rearAircraftOpacity * 100))}%`}
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.transparency.rearAircraftOpacity}
                    testId="slider-rear-aircraft-opacity"
                    onChange={(v) => {
                      setTransparencySetting("rearAircraftOpacity", v);
                    }}
                  />
                  <RangeRow
                    label={t.settings.rearSatelliteOpacity}
                    valueText={`${String(Math.round(settings.transparency.rearSatelliteOpacity * 100))}%`}
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.transparency.rearSatelliteOpacity}
                    testId="slider-rear-satellite-opacity"
                    onChange={(v) => {
                      setTransparencySetting("rearSatelliteOpacity", v);
                    }}
                  />
                  <RangeRow
                    label={t.settings.rearOrbitOpacity}
                    valueText={`${String(Math.round(settings.transparency.rearOrbitOpacity * 100))}%`}
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.transparency.rearOrbitOpacity}
                    testId="slider-rear-orbit-opacity"
                    onChange={(v) => {
                      setTransparencySetting("rearOrbitOpacity", v);
                    }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-hud/12 pt-2.5">
                  <p className="hud-label text-[0.5rem]">{t.settings.lightingSection}</p>
                  <button
                    type="button"
                    data-testid="reset-lighting-btn"
                    onClick={resetLighting}
                    className="font-mono text-[0.5rem] text-muted-foreground transition-colors hover:text-hud"
                  >
                    {t.settings.resetLighting}
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <ToggleChip
                    label={t.settings.citiesToggle}
                    checked={settings.layers.cityLights}
                    testId="config-toggle-cities"
                    onToggle={() => {
                      toggleLayer("cityLights");
                    }}
                  />
                  <ToggleChip
                    label={t.settings.bordersToggle}
                    checked={settings.layers.borders}
                    testId="config-toggle-borders"
                    onToggle={() => {
                      toggleLayer("borders");
                    }}
                  />
                  <ToggleChip
                    label={t.settings.trailsToggle}
                    checked={settings.layers.trajectories}
                    testId="config-toggle-trails"
                    onToggle={() => {
                      toggleLayer("trajectories");
                    }}
                  />
                </div>

                <RangeRow
                  label={t.settings.cityIntensity}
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
                  label={t.settings.cityOpacity}
                  valueText={`${String(Math.round(settings.lighting.cityOpacity * 100))}%`}
                  min={0}
                  max={2}
                  step={0.05}
                  value={settings.lighting.cityOpacity}
                  testId="slider-city-opacity"
                  onChange={(v) => {
                    setLightingSetting("cityOpacity", v);
                  }}
                />
                <RangeRow
                  label={t.settings.borderOpacity}
                  valueText={`${String(Math.round(settings.lighting.borderOpacity * 100))}%`}
                  min={0}
                  max={2}
                  step={0.05}
                  value={settings.lighting.borderOpacity}
                  testId="slider-border-opacity"
                  onChange={(v) => {
                    setLightingSetting("borderOpacity", v);
                  }}
                />
                <RangeRow
                  label={t.settings.atmosphereGlow}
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
                  label={t.settings.trajectoryOpacity}
                  valueText={`${String(Math.round(settings.lighting.trajectoryOpacity * 100))}%`}
                  min={0}
                  max={2}
                  step={0.05}
                  value={settings.lighting.trajectoryOpacity}
                  testId="slider-trajectory-opacity"
                  onChange={(v) => {
                    setLightingSetting("trajectoryOpacity", v);
                  }}
                />
                <RangeRow
                  label={t.settings.sceneBrightness}
                  valueText={`${String(Math.round(settings.lighting.sceneBrightness * 100))}%`}
                  min={0}
                  max={2}
                  step={0.05}
                  value={settings.lighting.sceneBrightness}
                  testId="slider-scene-brightness"
                  onChange={(v) => {
                    setLightingSetting("sceneBrightness", v);
                  }}
                />

                <div className="space-y-2 border-t border-hud/12 pt-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="hud-label text-[0.5rem]">{t.settings.markerSizesSection}</p>
                    <button
                      type="button"
                      data-testid="reset-marker-sizes-btn"
                      onClick={resetMarkerSizes}
                      className="font-mono text-[0.5rem] text-muted-foreground transition-colors hover:text-hud"
                    >
                      {t.settings.resetMarkerSizes}
                    </button>
                  </div>
                  <RangeRow
                    label={t.settings.aircraftMarkerSize}
                    valueText={`${String(Math.round(settings.markers.aircraftScale * 100))}%`}
                    min={MIN_MARKER_SCALE}
                    max={MAX_MARKER_SCALE}
                    step={0.05}
                    value={settings.markers.aircraftScale}
                    testId="slider-aircraft-size"
                    onChange={(v) => {
                      setMarkerSizeSetting("aircraftScale", v);
                    }}
                  />
                  <RangeRow
                    label={t.settings.satelliteMarkerSize}
                    valueText={`${String(Math.round(settings.markers.satelliteScale * 100))}%`}
                    min={MIN_MARKER_SCALE}
                    max={MAX_MARKER_SCALE}
                    step={0.05}
                    value={settings.markers.satelliteScale}
                    testId="slider-satellite-size"
                    onChange={(v) => {
                      setMarkerSizeSetting("satelliteScale", v);
                    }}
                  />
                </div>

                <div className="space-y-1.5 border-t border-hud/12 pt-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="hud-label text-[0.5rem]">{t.settings.colorsSection}</p>
                    <button
                      type="button"
                      data-testid="reset-colors-btn"
                      onClick={resetColors}
                      className="font-mono text-[0.5rem] text-muted-foreground transition-colors hover:text-hud"
                    >
                      {t.settings.resetColors}
                    </button>
                  </div>
                  <div className="space-y-1">
                    {colorEntries.map((entry) => (
                      <ColorRow
                        key={entry.key}
                        label={entry.label}
                        value={settings.colors[entry.key]}
                        testId={entry.testId}
                        onChange={(hex) => {
                          setColorSetting(entry.key, hex);
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {tab === "demo" ? (
              <div className="mt-3 space-y-2.5">
                <p className="rounded-xl border border-amber-300/20 bg-amber-400/5 px-2.5 py-1.5 text-[0.6rem] leading-4 text-muted-foreground">
                  {isDemo ? t.settings.demoBannerActive : t.settings.demoBannerInactive}
                </p>

                <RangeRow
                  label={t.settings.demoAircraft}
                  valueText={settings.demo.aircraftCount.toLocaleString("en-US")}
                  min={0}
                  max={MAX_DEMO_AIRCRAFT_SETTING}
                  step={50}
                  value={settings.demo.aircraftCount}
                  testId="slider-demo-aircraft"
                  onChange={(v) => {
                    setDemoSetting("aircraftCount", v);
                  }}
                />
                <RangeRow
                  label={t.settings.demoSatellites}
                  valueText={settings.demo.satelliteCount.toLocaleString("en-US")}
                  min={0}
                  max={MAX_DEMO_SATELLITES_SETTING}
                  step={25}
                  value={settings.demo.satelliteCount}
                  testId="slider-demo-satellites"
                  onChange={(v) => {
                    setDemoSetting("satelliteCount", v);
                  }}
                />
                <RangeRow
                  label={t.settings.demoRockets}
                  valueText={String(settings.demo.rocketCount)}
                  min={0}
                  max={MAX_DEMO_ROCKETS_SETTING}
                  step={2}
                  value={settings.demo.rocketCount}
                  testId="slider-demo-rockets"
                  onChange={(v) => {
                    setDemoSetting("rocketCount", v);
                  }}
                />
                <RangeRow
                  label={t.settings.demoCables}
                  valueText={String(settings.demo.cableCount)}
                  min={0}
                  max={MAX_DEMO_CABLES_SETTING}
                  step={2}
                  value={settings.demo.cableCount}
                  testId="slider-demo-cables"
                  onChange={(v) => {
                    setDemoSetting("cableCount", v);
                  }}
                />
              </div>
            ) : null}

            <p className="mt-3 border-t border-hud/12 pt-2 text-[0.58rem] text-muted-foreground/75">
              {t.settings.footerNote}
            </p>
          </section>
        </DraggablePanel>
      ) : null}
    </div>
  );
}
