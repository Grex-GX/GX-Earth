// Extensible selection hook for double pinch. Future city/region pickers set a
// target; with none set, a double pinch selects nothing.
export type SelectionTarget = { id: string; select: () => void };

let current: SelectionTarget | null = null;

export function setSelectionTarget(target: SelectionTarget | null): void {
  current = target;
}

export function selectCurrentTarget(): string | null {
  if (current === null) {
    return null;
  }
  current.select();
  return current.id;
}
