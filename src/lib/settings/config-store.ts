import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";

import type { DataMode } from "@/lib/data-mode";

export const SETTINGS_STORAGE_KEY = "gx-earth-settings-v2";
export const SAVED_DEFAULT_SETTINGS_STORAGE_KEY = "gx-earth-saved-defaults-v1";

export const MAX_DEMO_AIRCRAFT_SETTING = 3000;
export const MAX_DEMO_SATELLITES_SETTING = 1000;
export const MAX_DEMO_ROCKETS_SETTING = 100;
export const MAX_DEMO_CABLES_SETTING = 100;

export const DEFAULT_DEMO_AIRCRAFT = 1000;
export const DEFAULT_DEMO_SATELLITES = 500;
export const DEFAULT_DEMO_ROCKETS = 30;
export const DEFAULT_DEMO_CABLES = 30;

export const MIN_MARKER_SCALE = 0.5;
export const MAX_MARKER_SCALE = 2.0;
export const DEFAULT_AIRCRAFT_MARKER_SCALE = 1.0;
export const DEFAULT_SATELLITE_MARKER_SCALE = 1.0;

export type AppLanguage = "en" | "es" | "zh";

export type LayerVisibilitySettings = {
  aircraft: boolean;
  satellites: boolean;
  rockets: boolean;
  cables: boolean;
  cityLights: boolean;
  borders: boolean;
  trajectories: boolean;
};

export type DemoSimulationSettings = {
  aircraftCount: number;
  satelliteCount: number;
  rocketCount: number;
  cableCount: number;
};

export type EarthLightingSettings = {
  cityIntensity: number;
  cityOpacity: number;
  borderOpacity: number;
  atmosphereGlow: number;
  trajectoryOpacity: number;
  sceneBrightness: number;
};

export type TransparencyPresetId = "depth" | "holographic" | "xray";
export type TransparencyProfile = TransparencyPresetId | "custom";

export type TransparencySettings = {
  profile: TransparencyProfile;
  earthOceanOpacity: number;
  earthContinentOpacity: number;
  rearAircraftOpacity: number;
  rearSatelliteOpacity: number;
  rearOrbitOpacity: number;
};

export const TRANSPARENCY_PRESETS: Record<
  TransparencyPresetId,
  Omit<TransparencySettings, "profile">
> = {
  depth: {
    earthOceanOpacity: 1.0,
    earthContinentOpacity: 1.0,
    rearAircraftOpacity: 0.0,
    rearSatelliteOpacity: 0.0,
    rearOrbitOpacity: 0.08,
  },
  holographic: {
    earthOceanOpacity: 0.55,
    earthContinentOpacity: 0.82,
    rearAircraftOpacity: 0.35,
    rearSatelliteOpacity: 0.3,
    rearOrbitOpacity: 0.38,
  },
  xray: {
    earthOceanOpacity: 0.22,
    earthContinentOpacity: 0.52,
    rearAircraftOpacity: 0.68,
    rearSatelliteOpacity: 0.62,
    rearOrbitOpacity: 0.72,
  },
};

export const DEFAULT_TRANSPARENCY_SETTINGS: TransparencySettings = {
  profile: "holographic",
  ...TRANSPARENCY_PRESETS.holographic,
};

export function applyTransparencyPreset(preset: TransparencyPresetId): TransparencySettings {
  return { profile: preset, ...TRANSPARENCY_PRESETS[preset] };
}

function matchTransparencyProfile(
  values: Omit<TransparencySettings, "profile">,
): TransparencyProfile {
  const presets: ReadonlyArray<TransparencyPresetId> = ["depth", "holographic", "xray"];
  for (const id of presets) {
    const p = TRANSPARENCY_PRESETS[id];
    if (
      Math.abs(values.earthOceanOpacity - p.earthOceanOpacity) < 0.005 &&
      Math.abs(values.earthContinentOpacity - p.earthContinentOpacity) < 0.005 &&
      Math.abs(values.rearAircraftOpacity - p.rearAircraftOpacity) < 0.005 &&
      Math.abs(values.rearSatelliteOpacity - p.rearSatelliteOpacity) < 0.005 &&
      Math.abs(values.rearOrbitOpacity - p.rearOrbitOpacity) < 0.005
    ) {
      return id;
    }
  }
  return "custom";
}

export type ColorSettings = {
  aircraft: string;
  satellites: string;
  rockets: string;
  cables: string;
  cityLights: string;
  trajectories: string;
  borders: string;
  atmosphere: string;
};

export type MarkerSizeSettings = {
  aircraftScale: number;
  satelliteScale: number;
};

export type HandTrackingPreferences = {
  autoExpandPanel: boolean;
  showReticle: boolean;
};

export type InterfacePreferences = {
  showHoverTooltips: boolean;
  enableShortcuts: boolean;
};

export type AppPreferences = {
  handTracking: HandTrackingPreferences;
  interface: InterfacePreferences;
};

export type PanelOffset = {
  x: number;
  y: number;
};

export type PanelId = "layers" | "settings" | "gesture" | "entity" | "developer";

export type PanelLayoutSettings = {
  layers: PanelOffset | null;
  settings: PanelOffset | null;
  gesture: PanelOffset | null;
  entity: PanelOffset | null;
  developer: PanelOffset | null;
};

export type DeveloperSettings = {
  enabled: boolean;
  showDiagnosticOverlay: boolean;
  showCameraMetrics: boolean;
};

export type AppSettings = {
  dataMode: DataMode;
  defaultDataMode: DataMode;
  language: AppLanguage;
  layers: LayerVisibilitySettings;
  demo: DemoSimulationSettings;
  lighting: EarthLightingSettings;
  transparency: TransparencySettings;
  markers: MarkerSizeSettings;
  colors: ColorSettings;
  preferences: AppPreferences;
  panelLayout: PanelLayoutSettings;
  developer: DeveloperSettings;
};

export const DEFAULT_LIGHTING_SETTINGS: EarthLightingSettings = {
  cityIntensity: 1.0,
  cityOpacity: 1.5,
  borderOpacity: 1.5,
  atmosphereGlow: 1.5,
  trajectoryOpacity: 1.0,
  sceneBrightness: 0.5,
};

export const DEFAULT_DEMO_SETTINGS: DemoSimulationSettings = {
  aircraftCount: DEFAULT_DEMO_AIRCRAFT,
  satelliteCount: DEFAULT_DEMO_SATELLITES,
  rocketCount: DEFAULT_DEMO_ROCKETS,
  cableCount: DEFAULT_DEMO_CABLES,
};

export const DEFAULT_COLOR_SETTINGS: ColorSettings = {
  aircraft: "#00c8ff",
  satellites: "#7de8ff",
  rockets: "#fbbf24",
  cables: "#14b8a6",
  cityLights: "#00c8ff",
  trajectories: "#00c8ff",
  borders: "#22d2ff",
  atmosphere: "#00c8ff",
};

export const DEFAULT_MARKER_SIZE_SETTINGS: MarkerSizeSettings = {
  aircraftScale: DEFAULT_AIRCRAFT_MARKER_SCALE,
  satelliteScale: DEFAULT_SATELLITE_MARKER_SCALE,
};

export const DEFAULT_PREFERENCES: AppPreferences = {
  handTracking: {
    autoExpandPanel: false,
    showReticle: true,
  },
  interface: {
    showHoverTooltips: true,
    enableShortcuts: true,
  },
};

export const DEFAULT_PANEL_LAYOUT: PanelLayoutSettings = {
  layers: null,
  settings: null,
  gesture: null,
  entity: null,
  developer: null,
};

export const DEFAULT_DEVELOPER_SETTINGS: DeveloperSettings = {
  enabled: false,
  showDiagnosticOverlay: false,
  showCameraMetrics: true,
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  dataMode: "real",
  defaultDataMode: "real",
  language: "en",
  layers: {
    aircraft: false,
    satellites: false,
    rockets: false,
    cables: false,
    cityLights: true,
    borders: true,
    trajectories: true,
  },
  demo: { ...DEFAULT_DEMO_SETTINGS },
  lighting: { ...DEFAULT_LIGHTING_SETTINGS },
  transparency: { ...DEFAULT_TRANSPARENCY_SETTINGS },
  markers: { ...DEFAULT_MARKER_SIZE_SETTINGS },
  colors: { ...DEFAULT_COLOR_SETTINGS },
  preferences: {
    handTracking: { ...DEFAULT_PREFERENCES.handTracking },
    interface: { ...DEFAULT_PREFERENCES.interface },
  },
  panelLayout: { ...DEFAULT_PANEL_LAYOUT },
  developer: { ...DEFAULT_DEVELOPER_SETTINGS },
};

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/u;

export function isValidHexColor(hex: string): boolean {
  return HEX_COLOR_PATTERN.test(hex.trim());
}

export function normalizeHexColor(raw: string, fallback: string): string {
  const trimmed = raw.trim();
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  if (HEX_COLOR_PATTERN.test(withHash)) {
    return withHash.toLowerCase();
  }
  return fallback;
}

function clampNum(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, value));
}

function clampInt(value: number, min: number, max: number): number {
  return Math.round(clampNum(value, min, max));
}

function sanitizeOffset(raw: PanelOffset | null | undefined): PanelOffset | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  if (!Number.isFinite(raw.x) || !Number.isFinite(raw.y)) {
    return null;
  }
  return {
    x: Math.round(clampNum(raw.x, -4000, 4000)),
    y: Math.round(clampNum(raw.y, -4000, 4000)),
  };
}

const panelOffsetSchema = z
  .object({
    x: z.number().finite(),
    y: z.number().finite(),
  })
  .nullable();

const partialSettingsSchema = z.object({
  dataMode: z.enum(["real", "demo"]).optional(),
  defaultDataMode: z.enum(["real", "demo"]).optional(),
  language: z.enum(["en", "es", "zh"]).optional(),
  layers: z
    .object({
      aircraft: z.boolean().optional(),
      satellites: z.boolean().optional(),
      rockets: z.boolean().optional(),
      cables: z.boolean().optional(),
      cityLights: z.boolean().optional(),
      borders: z.boolean().optional(),
      trajectories: z.boolean().optional(),
    })
    .optional(),
  demo: z
    .object({
      aircraftCount: z.number().finite().optional(),
      satelliteCount: z.number().finite().optional(),
      rocketCount: z.number().finite().optional(),
      cableCount: z.number().finite().optional(),
      // Legacy v1 percentage field mapped gracefully when importing older payloads.
      cableDensity: z.number().finite().optional(),
    })
    .optional(),
  lighting: z
    .object({
      cityIntensity: z.number().finite().optional(),
      cityOpacity: z.number().finite().optional(),
      borderOpacity: z.number().finite().optional(),
      atmosphereGlow: z.number().finite().optional(),
      trajectoryOpacity: z.number().finite().optional(),
      sceneBrightness: z.number().finite().optional(),
    })
    .optional(),
  transparency: z
    .object({
      profile: z.enum(["depth", "holographic", "xray", "custom"]).optional(),
      earthOceanOpacity: z.number().finite().optional(),
      earthContinentOpacity: z.number().finite().optional(),
      rearAircraftOpacity: z.number().finite().optional(),
      rearSatelliteOpacity: z.number().finite().optional(),
      rearOrbitOpacity: z.number().finite().optional(),
    })
    .optional(),
  markers: z
    .object({
      aircraftScale: z.number().finite().optional(),
      satelliteScale: z.number().finite().optional(),
    })
    .optional(),
  colors: z
    .object({
      aircraft: z.string().optional(),
      satellites: z.string().optional(),
      rockets: z.string().optional(),
      cables: z.string().optional(),
      cityLights: z.string().optional(),
      trajectories: z.string().optional(),
      borders: z.string().optional(),
      atmosphere: z.string().optional(),
    })
    .optional(),
  preferences: z
    .object({
      handTracking: z
        .object({
          autoExpandPanel: z.boolean().optional(),
          showReticle: z.boolean().optional(),
        })
        .optional(),
      interface: z
        .object({
          showHoverTooltips: z.boolean().optional(),
          enableShortcuts: z.boolean().optional(),
        })
        .optional(),
    })
    .optional(),
  panelLayout: z
    .object({
      layers: panelOffsetSchema.optional(),
      settings: panelOffsetSchema.optional(),
      gesture: panelOffsetSchema.optional(),
      entity: panelOffsetSchema.optional(),
      developer: panelOffsetSchema.optional(),
    })
    .optional(),
  developer: z
    .object({
      enabled: z.boolean().optional(),
      showDiagnosticOverlay: z.boolean().optional(),
      showCameraMetrics: z.boolean().optional(),
    })
    .optional(),
});

function clonePanelOffset(offset: PanelOffset | null): PanelOffset | null {
  return offset === null ? null : { x: offset.x, y: offset.y };
}

export function cloneAppSettings(source: AppSettings): AppSettings {
  return {
    dataMode: source.dataMode,
    defaultDataMode: source.defaultDataMode,
    language: source.language,
    layers: { ...source.layers },
    demo: { ...source.demo },
    lighting: { ...source.lighting },
    transparency: { ...source.transparency },
    markers: { ...source.markers },
    colors: { ...source.colors },
    preferences: {
      handTracking: { ...source.preferences.handTracking },
      interface: { ...source.preferences.interface },
    },
    panelLayout: {
      layers: clonePanelOffset(source.panelLayout.layers),
      settings: clonePanelOffset(source.panelLayout.settings),
      gesture: clonePanelOffset(source.panelLayout.gesture),
      entity: clonePanelOffset(source.panelLayout.entity),
      developer: clonePanelOffset(source.panelLayout.developer),
    },
    developer: { ...source.developer },
  };
}

export function cloneDefaultSettings(): AppSettings {
  return cloneAppSettings(DEFAULT_APP_SETTINGS);
}

export function parseSavedSettings(rawJson: string | null): AppSettings | null {
  if (rawJson === null || rawJson.trim().length === 0) {
    return null;
  }
  let decoded: ReturnType<typeof JSON.parse>;
  try {
    decoded = JSON.parse(rawJson);
  } catch {
    return null;
  }
  const parsed = partialSettingsSchema.safeParse(decoded);
  if (!parsed.success) {
    return null;
  }
  return sanitizeSettings(rawJson);
}

export function sanitizeSettings(rawJson: string | null): AppSettings {
  if (rawJson === null || rawJson.trim().length === 0) {
    return cloneDefaultSettings();
  }
  let decoded: ReturnType<typeof JSON.parse>;
  try {
    decoded = JSON.parse(rawJson);
  } catch {
    return cloneDefaultSettings();
  }
  const parsed = partialSettingsSchema.safeParse(decoded);
  if (!parsed.success) {
    return cloneDefaultSettings();
  }
  const d = parsed.data;
  const def = DEFAULT_APP_SETTINGS;
  const defaultMode = d.defaultDataMode ?? def.defaultDataMode;
  const legacyCableCount =
    d.demo?.cableDensity === undefined
      ? undefined
      : clampInt((d.demo.cableDensity / 100) * DEFAULT_DEMO_CABLES, 0, MAX_DEMO_CABLES_SETTING);

  return {
    dataMode: d.dataMode ?? defaultMode,
    defaultDataMode: defaultMode,
    language: d.language ?? def.language,
    layers: {
      aircraft: d.layers?.aircraft ?? def.layers.aircraft,
      satellites: d.layers?.satellites ?? def.layers.satellites,
      rockets: d.layers?.rockets ?? def.layers.rockets,
      cables: d.layers?.cables ?? def.layers.cables,
      cityLights: d.layers?.cityLights ?? def.layers.cityLights,
      borders: d.layers?.borders ?? def.layers.borders,
      trajectories: d.layers?.trajectories ?? def.layers.trajectories,
    },
    demo: {
      aircraftCount: clampInt(
        d.demo?.aircraftCount ?? DEFAULT_DEMO_SETTINGS.aircraftCount,
        0,
        MAX_DEMO_AIRCRAFT_SETTING,
      ),
      satelliteCount: clampInt(
        d.demo?.satelliteCount ?? DEFAULT_DEMO_SETTINGS.satelliteCount,
        0,
        MAX_DEMO_SATELLITES_SETTING,
      ),
      rocketCount: clampInt(
        d.demo?.rocketCount ?? DEFAULT_DEMO_SETTINGS.rocketCount,
        0,
        MAX_DEMO_ROCKETS_SETTING,
      ),
      cableCount: clampInt(
        d.demo?.cableCount ?? legacyCableCount ?? DEFAULT_DEMO_SETTINGS.cableCount,
        0,
        MAX_DEMO_CABLES_SETTING,
      ),
    },
    lighting: {
      cityIntensity: clampNum(
        d.lighting?.cityIntensity ?? DEFAULT_LIGHTING_SETTINGS.cityIntensity,
        0,
        2,
      ),
      cityOpacity: clampNum(
        d.lighting?.cityOpacity ?? DEFAULT_LIGHTING_SETTINGS.cityOpacity,
        0,
        2,
      ),
      borderOpacity: clampNum(
        d.lighting?.borderOpacity ?? DEFAULT_LIGHTING_SETTINGS.borderOpacity,
        0,
        2,
      ),
      atmosphereGlow: clampNum(
        d.lighting?.atmosphereGlow ?? DEFAULT_LIGHTING_SETTINGS.atmosphereGlow,
        0,
        2,
      ),
      trajectoryOpacity: clampNum(
        d.lighting?.trajectoryOpacity ?? DEFAULT_LIGHTING_SETTINGS.trajectoryOpacity,
        0,
        2,
      ),
      sceneBrightness: clampNum(
        d.lighting?.sceneBrightness ?? DEFAULT_LIGHTING_SETTINGS.sceneBrightness,
        0,
        2,
      ),
    },
    transparency: {
      profile: d.transparency?.profile ?? DEFAULT_TRANSPARENCY_SETTINGS.profile,
      earthOceanOpacity:
        Math.round(
          clampNum(
            d.transparency?.earthOceanOpacity ?? DEFAULT_TRANSPARENCY_SETTINGS.earthOceanOpacity,
            0,
            1,
          ) * 100,
        ) / 100,
      earthContinentOpacity:
        Math.round(
          clampNum(
            d.transparency?.earthContinentOpacity ??
              DEFAULT_TRANSPARENCY_SETTINGS.earthContinentOpacity,
            0,
            1,
          ) * 100,
        ) / 100,
      rearAircraftOpacity:
        Math.round(
          clampNum(
            d.transparency?.rearAircraftOpacity ?? DEFAULT_TRANSPARENCY_SETTINGS.rearAircraftOpacity,
            0,
            1,
          ) * 100,
        ) / 100,
      rearSatelliteOpacity:
        Math.round(
          clampNum(
            d.transparency?.rearSatelliteOpacity ??
              DEFAULT_TRANSPARENCY_SETTINGS.rearSatelliteOpacity,
            0,
            1,
          ) * 100,
        ) / 100,
      rearOrbitOpacity:
        Math.round(
          clampNum(
            d.transparency?.rearOrbitOpacity ?? DEFAULT_TRANSPARENCY_SETTINGS.rearOrbitOpacity,
            0,
            1,
          ) * 100,
        ) / 100,
    },
    markers: {
      aircraftScale:
        Math.round(
          clampNum(
            d.markers?.aircraftScale ?? DEFAULT_MARKER_SIZE_SETTINGS.aircraftScale,
            MIN_MARKER_SCALE,
            MAX_MARKER_SCALE,
          ) * 100,
        ) / 100,
      satelliteScale:
        Math.round(
          clampNum(
            d.markers?.satelliteScale ?? DEFAULT_MARKER_SIZE_SETTINGS.satelliteScale,
            MIN_MARKER_SCALE,
            MAX_MARKER_SCALE,
          ) * 100,
        ) / 100,
    },
    colors: {
      aircraft: normalizeHexColor(d.colors?.aircraft ?? "", DEFAULT_COLOR_SETTINGS.aircraft),
      satellites: normalizeHexColor(d.colors?.satellites ?? "", DEFAULT_COLOR_SETTINGS.satellites),
      rockets: normalizeHexColor(d.colors?.rockets ?? "", DEFAULT_COLOR_SETTINGS.rockets),
      cables: normalizeHexColor(d.colors?.cables ?? "", DEFAULT_COLOR_SETTINGS.cables),
      cityLights: normalizeHexColor(d.colors?.cityLights ?? "", DEFAULT_COLOR_SETTINGS.cityLights),
      trajectories: normalizeHexColor(
        d.colors?.trajectories ?? "",
        DEFAULT_COLOR_SETTINGS.trajectories,
      ),
      borders: normalizeHexColor(d.colors?.borders ?? "", DEFAULT_COLOR_SETTINGS.borders),
      atmosphere: normalizeHexColor(d.colors?.atmosphere ?? "", DEFAULT_COLOR_SETTINGS.atmosphere),
    },
    preferences: {
      handTracking: {
        autoExpandPanel:
          d.preferences?.handTracking?.autoExpandPanel ??
          DEFAULT_PREFERENCES.handTracking.autoExpandPanel,
        showReticle:
          d.preferences?.handTracking?.showReticle ?? DEFAULT_PREFERENCES.handTracking.showReticle,
      },
      interface: {
        showHoverTooltips:
          d.preferences?.interface?.showHoverTooltips ??
          DEFAULT_PREFERENCES.interface.showHoverTooltips,
        enableShortcuts:
          d.preferences?.interface?.enableShortcuts ?? DEFAULT_PREFERENCES.interface.enableShortcuts,
      },
    },
    panelLayout: {
      layers: sanitizeOffset(d.panelLayout?.layers),
      settings: sanitizeOffset(d.panelLayout?.settings),
      gesture: sanitizeOffset(d.panelLayout?.gesture),
      entity: sanitizeOffset(d.panelLayout?.entity),
      developer: sanitizeOffset(d.panelLayout?.developer),
    },
    developer: {
      enabled: d.developer?.enabled ?? DEFAULT_DEVELOPER_SETTINGS.enabled,
      showDiagnosticOverlay:
        d.developer?.showDiagnosticOverlay ?? DEFAULT_DEVELOPER_SETTINGS.showDiagnosticOverlay,
      showCameraMetrics:
        d.developer?.showCameraMetrics ?? DEFAULT_DEVELOPER_SETTINGS.showCameraMetrics,
    },
  };
}

export type StorageLike = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

function getBrowserStorage(): StorageLike | null {
  if (!("window" in globalThis)) {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadSavedUserDefaults(storage?: StorageLike | null): AppSettings | null {
  const target = storage === undefined ? getBrowserStorage() : storage;
  if (target === null) {
    return null;
  }
  try {
    return parseSavedSettings(target.getItem(SAVED_DEFAULT_SETTINGS_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function saveUserDefaultsToStorage(
  settings: AppSettings,
  storage?: StorageLike | null,
): void {
  const target = storage === undefined ? getBrowserStorage() : storage;
  if (target === null) {
    return;
  }
  try {
    target.setItem(SAVED_DEFAULT_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage quota or private browsing restrictions should never interrupt interaction.
  }
}

export function resolveResetSettings(storage?: StorageLike | null): AppSettings {
  const saved = loadSavedUserDefaults(storage);
  return saved === null ? cloneDefaultSettings() : cloneAppSettings(saved);
}

export function loadPersistedSettings(storage?: StorageLike | null): AppSettings {
  const target = storage === undefined ? getBrowserStorage() : storage;
  if (target === null) {
    return cloneDefaultSettings();
  }
  try {
    const active = parseSavedSettings(target.getItem(SETTINGS_STORAGE_KEY));
    if (active !== null) {
      return active;
    }
    return resolveResetSettings(target);
  } catch {
    return cloneDefaultSettings();
  }
}

export function savePersistedSettings(settings: AppSettings, storage?: StorageLike | null): void {
  const target = storage === undefined ? getBrowserStorage() : storage;
  if (target === null) {
    return;
  }
  try {
    target.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage quota or private browsing restrictions should never interrupt interaction.
  }
}

export type AppSettingsController = {
  settings: AppSettings;
  hasSavedDefaults: boolean;
  setDataMode: (mode: DataMode) => void;
  setDefaultDataMode: (mode: DataMode) => void;
  setLanguage: (lang: AppLanguage) => void;
  setLayerVisible: (key: keyof LayerVisibilitySettings, visible: boolean) => void;
  toggleLayer: (key: keyof LayerVisibilitySettings) => void;
  setDemoSetting: (key: keyof DemoSimulationSettings, value: number) => void;
  setLightingSetting: (key: keyof EarthLightingSettings, value: number) => void;
  setTransparencyProfile: (preset: TransparencyPresetId) => void;
  setTransparencySetting: (
    key: keyof Omit<TransparencySettings, "profile">,
    value: number,
  ) => void;
  setMarkerSizeSetting: (key: keyof MarkerSizeSettings, value: number) => void;
  setColorSetting: (key: keyof ColorSettings, hex: string) => void;
  setHandTrackingPreference: (key: keyof HandTrackingPreferences, value: boolean) => void;
  setInterfacePreference: (key: keyof InterfacePreferences, value: boolean) => void;
  setPanelOffset: (panelId: PanelId, offset: PanelOffset | null) => void;
  setDeveloperSetting: (key: keyof DeveloperSettings, value: boolean) => void;
  saveUserDefaults: () => void;
  resetLighting: () => void;
  resetTransparency: () => void;
  resetMarkerSizes: () => void;
  resetColors: () => void;
  resetLayout: () => void;
  resetDeveloper: () => void;
  resetDefaults: () => void;
};

export function useAppSettings(): AppSettingsController {
  const [settings, setSettings] = useState<AppSettings>(() => loadPersistedSettings());
  const [savedDefaults, setSavedDefaults] = useState<AppSettings | null>(() =>
    loadSavedUserDefaults(),
  );
  const settingsRef = useRef<AppSettings>(settings);
  settingsRef.current = settings;

  useEffect(() => {
    savePersistedSettings(settings);
  }, [settings]);

  const setDataMode = useCallback((mode: DataMode): void => {
    setSettings((prev) => ({ ...prev, dataMode: mode }));
  }, []);

  const setDefaultDataMode = useCallback((mode: DataMode): void => {
    setSettings((prev) => ({ ...prev, defaultDataMode: mode }));
  }, []);

  const setLanguage = useCallback((lang: AppLanguage): void => {
    setSettings((prev) => ({ ...prev, language: lang }));
  }, []);

  const setLayerVisible = useCallback(
    (key: keyof LayerVisibilitySettings, visible: boolean): void => {
      setSettings((prev) => ({
        ...prev,
        layers: { ...prev.layers, [key]: visible },
      }));
    },
    [],
  );

  const toggleLayer = useCallback((key: keyof LayerVisibilitySettings): void => {
    setSettings((prev) => ({
      ...prev,
      layers: { ...prev.layers, [key]: !prev.layers[key] },
    }));
  }, []);

  const setDemoSetting = useCallback(
    (key: keyof DemoSimulationSettings, value: number): void => {
      const clamped =
        key === "aircraftCount"
          ? clampInt(value, 0, MAX_DEMO_AIRCRAFT_SETTING)
          : key === "satelliteCount"
            ? clampInt(value, 0, MAX_DEMO_SATELLITES_SETTING)
            : key === "rocketCount"
              ? clampInt(value, 0, MAX_DEMO_ROCKETS_SETTING)
              : clampInt(value, 0, MAX_DEMO_CABLES_SETTING);
      setSettings((prev) => ({
        ...prev,
        demo: { ...prev.demo, [key]: clamped },
      }));
    },
    [],
  );

  const setLightingSetting = useCallback(
    (key: keyof EarthLightingSettings, value: number): void => {
      const clamped = clampNum(value, 0, 2);
      setSettings((prev) => ({
        ...prev,
        lighting: { ...prev.lighting, [key]: clamped },
      }));
    },
    [],
  );

  const setTransparencyProfile = useCallback((preset: TransparencyPresetId): void => {
    setSettings((prev) => ({
      ...prev,
      transparency: applyTransparencyPreset(preset),
    }));
  }, []);

  const setTransparencySetting = useCallback(
    (key: keyof Omit<TransparencySettings, "profile">, value: number): void => {
      const clamped = Math.round(clampNum(value, 0, 1) * 100) / 100;
      setSettings((prev) => {
        const nextValues: Omit<TransparencySettings, "profile"> = {
          earthOceanOpacity: prev.transparency.earthOceanOpacity,
          earthContinentOpacity: prev.transparency.earthContinentOpacity,
          rearAircraftOpacity: prev.transparency.rearAircraftOpacity,
          rearSatelliteOpacity: prev.transparency.rearSatelliteOpacity,
          rearOrbitOpacity: prev.transparency.rearOrbitOpacity,
          [key]: clamped,
        };
        return {
          ...prev,
          transparency: {
            profile: matchTransparencyProfile(nextValues),
            ...nextValues,
          },
        };
      });
    },
    [],
  );

  const setMarkerSizeSetting = useCallback(
    (key: keyof MarkerSizeSettings, value: number): void => {
      const clamped = Math.round(clampNum(value, MIN_MARKER_SCALE, MAX_MARKER_SCALE) * 100) / 100;
      setSettings((prev) => ({
        ...prev,
        markers: { ...prev.markers, [key]: clamped },
      }));
    },
    [],
  );

  const setColorSetting = useCallback((key: keyof ColorSettings, hex: string): void => {
    const trimmed = hex.trim();
    const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
    if (!HEX_COLOR_PATTERN.test(withHash)) {
      return;
    }
    const normalized = withHash.toLowerCase();
    setSettings((prev) => ({
      ...prev,
      colors: { ...prev.colors, [key]: normalized },
    }));
  }, []);

  const setHandTrackingPreference = useCallback(
    (key: keyof HandTrackingPreferences, value: boolean): void => {
      setSettings((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          handTracking: { ...prev.preferences.handTracking, [key]: value },
        },
      }));
    },
    [],
  );

  const setInterfacePreference = useCallback(
    (key: keyof InterfacePreferences, value: boolean): void => {
      setSettings((prev) => ({
        ...prev,
        preferences: {
          ...prev.preferences,
          interface: { ...prev.preferences.interface, [key]: value },
        },
      }));
    },
    [],
  );

  const setPanelOffset = useCallback((panelId: PanelId, offset: PanelOffset | null): void => {
    const clean = sanitizeOffset(offset);
    setSettings((prev) => ({
      ...prev,
      panelLayout: { ...prev.panelLayout, [panelId]: clean },
    }));
  }, []);

  const setDeveloperSetting = useCallback((key: keyof DeveloperSettings, value: boolean): void => {
    setSettings((prev) => ({
      ...prev,
      developer: { ...prev.developer, [key]: value },
    }));
  }, []);

  const saveUserDefaults = useCallback((): void => {
    const snapshot = cloneAppSettings(settingsRef.current);
    saveUserDefaultsToStorage(snapshot);
    savePersistedSettings(snapshot);
    setSavedDefaults(snapshot);
  }, []);

  const resetLighting = useCallback((): void => {
    const base = savedDefaults === null ? DEFAULT_APP_SETTINGS : savedDefaults;
    setSettings((prev) => ({
      ...prev,
      lighting: { ...base.lighting },
      layers: {
        ...prev.layers,
        cityLights: base.layers.cityLights,
        borders: base.layers.borders,
        trajectories: base.layers.trajectories,
      },
    }));
  }, [savedDefaults]);

  const resetTransparency = useCallback((): void => {
    const base =
      savedDefaults === null ? DEFAULT_TRANSPARENCY_SETTINGS : savedDefaults.transparency;
    setSettings((prev) => ({
      ...prev,
      transparency: { ...base },
    }));
  }, [savedDefaults]);

  const resetMarkerSizes = useCallback((): void => {
    const base = savedDefaults === null ? DEFAULT_MARKER_SIZE_SETTINGS : savedDefaults.markers;
    setSettings((prev) => ({
      ...prev,
      markers: { ...base },
    }));
  }, [savedDefaults]);

  const resetColors = useCallback((): void => {
    const base = savedDefaults === null ? DEFAULT_COLOR_SETTINGS : savedDefaults.colors;
    setSettings((prev) => ({
      ...prev,
      colors: { ...base },
    }));
  }, [savedDefaults]);

  const resetLayout = useCallback((): void => {
    const base = savedDefaults === null ? DEFAULT_PANEL_LAYOUT : savedDefaults.panelLayout;
    setSettings((prev) => ({
      ...prev,
      panelLayout: {
        layers: clonePanelOffset(base.layers),
        settings: clonePanelOffset(base.settings),
        gesture: clonePanelOffset(base.gesture),
        entity: clonePanelOffset(base.entity),
        developer: clonePanelOffset(base.developer),
      },
    }));
  }, [savedDefaults]);

  const resetDeveloper = useCallback((): void => {
    const base = savedDefaults === null ? DEFAULT_DEVELOPER_SETTINGS : savedDefaults.developer;
    setSettings((prev) => ({
      ...prev,
      developer: { ...base },
    }));
  }, [savedDefaults]);

  const resetDefaults = useCallback((): void => {
    setSettings(
      savedDefaults === null ? cloneDefaultSettings() : cloneAppSettings(savedDefaults),
    );
  }, [savedDefaults]);

  return {
    settings,
    hasSavedDefaults: savedDefaults !== null,
    setDataMode,
    setDefaultDataMode,
    setLanguage,
    setLayerVisible,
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
    resetDeveloper,
    resetDefaults,
  };
}
