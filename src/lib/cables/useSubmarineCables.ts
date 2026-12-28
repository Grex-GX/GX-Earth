import { useEffect, useMemo, useState } from "react";

import type { DataMode } from "@/lib/data-mode";
import { curatedSubmarineCableProvider } from "./curated-cables";
import { buildAllCablePolylines } from "./geometry";
import type { BuiltCablePolylines } from "./geometry";
import type { SubmarineCableProvider, SubmarineCableRecord } from "./types";

export type SubmarineCablesController = {
  enabled: boolean;
  dataMode: DataMode;
  providerLabel: string;
  count: number;
  totalCount: number;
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

export function useSubmarineCables(params: {
  enabled: boolean;
  dataMode: DataMode;
  densityPercent?: number;
  provider?: SubmarineCableProvider;
}): SubmarineCablesController {
  const {
    enabled,
    dataMode,
    densityPercent = 100,
    provider = curatedSubmarineCableProvider,
  } = params;
  const [cables, setCables] = useState<ReadonlyArray<SubmarineCableRecord>>([]);

  useEffect(() => {
    if (!enabled) {
      return () => {};
    }
    const controller = new AbortController();
    const run = async (): Promise<void> => {
      try {
        const loaded = await provider.load(controller.signal);
        if (!controller.signal.aborted) {
          setCables(loaded);
        }
      } catch {
        // Provider errors leave previous dataset intact rather than crashing rendering.
      }
    };
    void run();
    return () => {
      controller.abort();
    };
  }, [enabled, provider]);

  // Build polylines once per dataset load; density slider slices without recomputing geometry.
  const allBuilt = useMemo(() => {
    if (!enabled) {
      return [];
    }
    return buildAllCablePolylines(cables);
  }, [enabled, cables]);

  const visibleBuilt = useMemo(() => {
    if (!enabled) {
      return [];
    }
    return sliceCablesByDensity(allBuilt, densityPercent);
  }, [enabled, allBuilt, densityPercent]);

  const visibleCables = useMemo(() => {
    if (!enabled) {
      return [];
    }
    return sliceCablesByDensity(cables, densityPercent);
  }, [enabled, cables, densityPercent]);

  return {
    enabled,
    dataMode,
    providerLabel: provider.label,
    count: enabled ? visibleBuilt.length : 0,
    totalCount: enabled ? allBuilt.length : 0,
    cables: visibleCables,
    built: visibleBuilt,
  };
}
