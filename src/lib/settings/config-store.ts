import { useCallback, useEffect, useState } from "react";
import { z } from "zod";

import type { DataMode } from "@/lib/data-mode";

export const SETTINGS_STORAGE_KEY = "gx-earth-settings-v1";

export const MAX_DEMO_AIRCRAFT_SETTING = 1000;
export const MAX_DEMO_SATELLITES_SETTING = 500;
export const MAX_DEMO_ROCKETS_SETTING = 24;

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
  cableDensity: number;
};

export type EarthLightingSettings = {
  cityIntensity: number;
  cityOpacity: number;
  borderOpacity: number;
  atmosphereGlow: number;
  trajectoryOpacity: number;
  sceneBrightness: number;
};

export type AppSettings = {
  dataMode: DataMode;
  layers: LayerVisibilitySettings;
  demo: DemoSimulationSettings;
  lighting: EarthLightingSettings;
};

export const DEFAULT_APP_SETTINGS: AppSettings = {
  dataMode: "real",
  layers: {
    aircraft: false,
    satellites: false,
    rockets: false,
    cables: false,
    cityLights: true,
    borders: true,
    trajectories: true,
  },
  demo: {
    aircraftCount: 180,
    satelliteCount: 60,
    rocketCount: 10,
    cableDensity: 100,
  },
  lighting: {
    cityIntensity: 1.0,
    cityOpacity: 1.0,
    borderOpacity: 1.0,
    atmosphereGlow: 1.0,
    trajectoryOpacity: 1.0,
    sceneBrightness: 1.0,
  },
};

function clampNum(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, value));
}

function clampInt(value: number, min: number, max: number): number {
  return Math.round(clampNum(value, min, max));
}

const partialSettingsSchema = z.object({
  dataMode: z.enum(["real", "demo"]).optional(),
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
});

export function cloneDefaultSettings(): AppSettings {
  return {
    dataMode: DEFAULT_APP_SETTINGS.dataMode,
    layers: { ...DEFAULT_APP_SETTINGS.layers },
    demo: { ...DEFAULT_APP_SETTINGS.demo },
    lighting: { ...DEFAULT_APP_SETTINGS.lighting },
  };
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
  return {
    dataMode: d.dataMode ?? def.dataMode,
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
        d.demo?.aircraftCount ?? def.demo.aircraftCount,
        0,
        MAX_DEMO_AIRCRAFT_SETTING,
      ),
      satelliteCount: clampInt(
        d.demo?.satelliteCount ?? def.demo.satelliteCount,
        0,
        MAX_DEMO_SATELLITES_SETTING,
      ),
      rocketCount: clampInt(
        d.demo?.rocketCount ?? def.demo.rocketCount,
        0,
        MAX_DEMO_ROCKETS_SETTING,
      ),
      cableDensity: clampInt(d.demo?.cableDensity ?? def.demo.cableDensity, 0, 100),
    },
    lighting: {
      cityIntensity: clampNum(d.lighting?.cityIntensity ?? def.lighting.cityIntensity, 0, 2),
      cityOpacity: clampNum(d.lighting?.cityOpacity ?? def.lighting.cityOpacity, 0, 1.5),
      borderOpacity: clampNum(d.lighting?.borderOpacity ?? def.lighting.borderOpacity, 0, 1.5),
      atmosphereGlow: clampNum(d.lighting?.atmosphereGlow ?? def.lighting.atmosphereGlow, 0, 2),
      trajectoryOpacity: clampNum(
        d.lighting?.trajectoryOpacity ?? def.lighting.trajectoryOpacity,
        0,
        1.5,
      ),
      sceneBrightness: clampNum(d.lighting?.sceneBrightness ?? def.lighting.sceneBrightness, 0.5, 1.6),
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

export function loadPersistedSettings(storage?: StorageLike | null): AppSettings {
  const target = storage === undefined ? getBrowserStorage() : storage;
  if (target === null) {
    return cloneDefaultSettings();
  }
  try {
    return sanitizeSettings(target.getItem(SETTINGS_STORAGE_KEY));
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
  setDataMode: (mode: DataMode) => void;
  setLayerVisible: (key: keyof LayerVisibilitySettings, visible: boolean) => void;
  toggleLayer: (key: keyof LayerVisibilitySettings) => void;
  setDemoSetting: (key: keyof DemoSimulationSettings, value: number) => void;
  setLightingSetting: (key: keyof EarthLightingSettings, value: number) => void;
  resetDefaults: () => void;
};

export function useAppSettings(): AppSettingsController {
  const [settings, setSettings] = useState<AppSettings>(() => loadPersistedSettings());

  useEffect(() => {
    savePersistedSettings(settings);
  }, [settings]);

  const setDataMode = useCallback((mode: DataMode): void => {
    setSettings((prev) => ({ ...prev, dataMode: mode }));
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
              : clampInt(value, 0, 100);
      setSettings((prev) => ({
        ...prev,
        demo: { ...prev.demo, [key]: clamped },
      }));
    },
    [],
  );

  const setLightingSetting = useCallback(
    (key: keyof EarthLightingSettings, value: number): void => {
      const clamped =
        key === "cityIntensity" || key === "atmosphereGlow"
          ? clampNum(value, 0, 2)
          : key === "sceneBrightness"
            ? clampNum(value, 0.5, 1.6)
            : clampNum(value, 0, 1.5);
      setSettings((prev) => ({
        ...prev,
        lighting: { ...prev.lighting, [key]: clamped },
      }));
    },
    [],
  );

  const resetDefaults = useCallback((): void => {
    setSettings(cloneDefaultSettings());
  }, []);

  return {
    settings,
    setDataMode,
    setLayerVisible,
    toggleLayer,
    setDemoSetting,
    setLightingSetting,
    resetDefaults,
  };
}
