import { useEffect, useMemo, useState } from "react";

import type { DataMode } from "@/lib/data-mode";
import { curatedSubmarineCableProvider } from "./curated-cables";
import {
  DEMO_CABLE_COUNT,
  generateDemoSubmarineCables,
  MAX_DEMO_CABLES,
} from "./demo-cables";
import { buildAllCablePolylines } from "./geometry";
import type { BuiltCablePolylines } from "./geometry";
import type { SubmarineCableProvider, SubmarineCableRecord } from "./types";

export type SubmarineCablesController = {
  enabled: boolean;
  dataMode: DataMode;
  providerLabel: string;
  count: number;
  generatedCount: number;
  totalCount: number;
  cacheStatus: string;
  cables: ReadonlyArray<SubmarineCableRecord>;
  built: ReadonlyArray<BuiltCablePolylines>;
};

export function sliceCablesByDensity<T>(
  items: ReadonlyArray<T>,
  densityPercent: number,
): ReadonlyArray<T> {
  const clamped = Math.max(0, Math.min(100, densityPercent));
  if (clamped >= 100) {
    return items;
  }
  if (clamped <= 0) {
    return [];
  }
  const target = Math.round((items.length * clamped) / 100);
  return items.slice(0, target);
}

const FULL_DEMO_CABLE_POOL = generateDemoSubmarineCables(MAX_DEMO_CABLES);

export function useSubmarineCables(params: {
  enabled: boolean;
  dataMode: DataMode;
  demoCount?: number;
  provider?: SubmarineCableProvider;
}): SubmarineCablesController {
  const {
    enabled,
    dataMode,
    demoCount = DEMO_CABLE_COUNT,
    provider = curatedSubmarineCableProvider,
  } = params;
  const [realCables, setRealCables] = useState<ReadonlyArray<SubmarineCableRecord>>([]);
  const isRealMode = dataMode === "real";

  useEffect(() => {
    if (!enabled || !isRealMode) {
      return () => {};
    }
    const controller = new AbortController();
    const run = async (): Promise<void> => {
      try {
        const loaded = await provider.load(controller.signal);
        if (!controller.signal.aborted) {
          setRealCables(loaded);
        }
      } catch {
        // Provider errors leave previous dataset intact rather than crashing rendering.
      }
    };
    void run();
    return () => {
      controller.abort();
    };
  }, [enabled, isRealMode, provider]);

  // Build polylines once per pool/dataset; DEMO count slider slices without rebuilding Three.js buffers.
  const allRealBuilt = useMemo(() => {
    if (!enabled || !isRealMode) {
      return [];
    }
    return buildAllCablePolylines(realCables);
  }, [enabled, isRealMode, realCables]);

  const allDemoBuilt = useMemo(() => {
    if (!enabled || isRealMode) {
      return [];
    }
    return buildAllCablePolylines(FULL_DEMO_CABLE_POOL);
  }, [enabled, isRealMode]);

  const clampedDemoCount = Math.max(0, Math.min(MAX_DEMO_CABLES, Math.round(demoCount)));

  if (!isRealMode) {
    const visibleBuilt = enabled ? allDemoBuilt.slice(0, clampedDemoCount) : [];
    const visibleCables = enabled ? FULL_DEMO_CABLE_POOL.slice(0, clampedDemoCount) : [];
    return {
      enabled,
      dataMode,
      providerLabel: "DEMO Subsea Pool",
      count: visibleBuilt.length,
      generatedCount: enabled ? FULL_DEMO_CABLE_POOL.length : 0,
      totalCount: enabled ? FULL_DEMO_CABLE_POOL.length : 0,
      cacheStatus: enabled ? "DEMO" : "OFF",
      cables: visibleCables,
      built: visibleBuilt,
    };
  }

  return {
    enabled,
    dataMode,
    providerLabel: provider.label,
    count: enabled ? allRealBuilt.length : 0,
    generatedCount: enabled ? allRealBuilt.length : 0,
    totalCount: enabled ? allRealBuilt.length : 0,
    cacheStatus: enabled ? "LOCAL" : "OFF",
    cables: enabled ? realCables : [],
    built: allRealBuilt,
  };
}
