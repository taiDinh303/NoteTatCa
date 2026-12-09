import { useSyncExternalStore } from "react";
import type { Label } from "../../domain/models";

// Shared bulk-label selection state. A double-click on a sidebar label
// enters select mode for that label. Card checkboxes reflect whether each
// note already carries the label (ticked = has it, unticked = doesn't).
// Tapping a card immediately adds or removes the label on that one note —
// no batch bar, no Done button.
type Snapshot = {
  selecting: boolean;
  targetLabel: Label | null;
};
let snapshot: Snapshot = { selecting: false, targetLabel: null };
const listeners = new Set<() => void>();
function emit(next: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
const getSnapshot = () => snapshot;

export const selectStore = {
  get selecting() {
    return snapshot.selecting;
  },
  get targetLabel(): Label | null {
    return snapshot.targetLabel;
  },
  /**
   * Double-click on a sidebar label: enter select mode for that label.
   * Retargeting to a different label keeps the mode active but swaps the
   * target.
   */
  startForLabel(label: Label) {
    if (snapshot.selecting && snapshot.targetLabel?.id === label.id) return;
    emit({ selecting: true, targetLabel: label });
  },
  exit() {
    if (!snapshot.selecting) return;
    emit({ selecting: false, targetLabel: null });
  },
};

export function useSelection() {
  return useSyncExternalStore(subscribe, getSnapshot);
}
