import type { PanelId } from "@/lib/settings/config-store";

export type HudPanelKey = "layers" | "settings" | "developer" | "gesture";

export type HudPanelVisibility = Record<HudPanelKey, boolean>;

export const DEFAULT_PANEL_Z_ORDER: ReadonlyArray<PanelId> = [
  "entity",
  "gesture",
  "developer",
  "layers",
  "settings",
];

// Toggles exactly one panel while preserving every other panel's open/closed state.
export function toggleIndependentPanel(
  prev: HudPanelVisibility,
  panel: HudPanelKey,
): HudPanelVisibility {
  return {
    ...prev,
    [panel]: !prev[panel],
  };
}

// Moves the focused panel to the end of the stack so it renders above siblings.
export function bringPanelToFront(
  order: ReadonlyArray<PanelId>,
  panel: PanelId,
): Array<PanelId> {
  const without = order.filter((item) => item !== panel);
  without.push(panel);
  return without;
}

export function computePanelZIndex(
  order: ReadonlyArray<PanelId>,
  panel: PanelId,
  baseZ = 30,
): number {
  const idx = order.indexOf(panel);
  return idx < 0 ? baseZ : baseZ + idx;
}

// Returns the topmost currently open panel so Escape closes one panel at a time.
export function findTopmostOpenPanel(
  order: ReadonlyArray<PanelId>,
  visibility: HudPanelVisibility,
): HudPanelKey | null {
  for (let i = order.length - 1; i >= 0; i -= 1) {
    const id = order[i];
    if (
      (id === "layers" || id === "settings" || id === "developer" || id === "gesture") &&
      visibility[id]
    ) {
      return id;
    }
  }
  return null;
}
