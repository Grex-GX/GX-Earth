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
  cables: ReadonlyArray<SubmarineCableRecord>;
  built: ReadonlyArray<BuiltCablePolylines>;
};

export function useSubmarineCables(params: {
  enabled: boolean;
  dataMode: DataMode;
  provider?: SubmarineCableProvider;
}): SubmarineCablesController {
  const { enabled, dataMode, provider = curatedSubmarineCableProvider } = params;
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

  const built = useMemo(() => {
    if (!enabled) {
      return [];
    }
    return buildAllCablePolylines(cables);
  }, [enabled, cables]);

  return {
    enabled,
    dataMode,
    providerLabel: provider.label,
    count: enabled ? built.length : 0,
    cables: enabled ? cables : [],
    built,
  };
}
