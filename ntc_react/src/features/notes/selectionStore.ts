import { useSyncExternalStore } from "react";
import type { Label, Note } from "../../domain/models";
import { workspace } from "../../app/runtime";
import { toast } from "sonner";
import { errorMessage } from "../../shared/utils";
import { t as tr } from "../../shared/i18n";
// Shared bulk-label selection state. It lives outside any component so the
// desktop sidebar, the mobile drawer, and the notes list all read the same
// selection: a double-click on a sidebar label starts the mode for that
// label, the cards toggle their membership, and the batch bar's Done button
// applies the target label to every selected note in one request.
type Snapshot = {
  selecting: boolean;
  ids: ReadonlySet<string>;
  targetLabel: Label | null;
};
const empty = new Set<string>();
let snapshot: Snapshot = { selecting: false, ids: empty, targetLabel: null };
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
   * Double-click on a sidebar label: enter bulk-select mode scoped to that
   * label. Tapping notes adds them to the selection; the batch bar's Done
   * button applies the label in one request. Re-entering for the same label
   * is a no-op; retargeting to a different label keeps the current note
   * selection so the user can switch the applied label without losing picks.
   */
  startForLabel(label: Label) {
    if (snapshot.selecting) {
      if (snapshot.targetLabel?.id === label.id) return;
      emit({ targetLabel: label });
      return;
    }
    emit({ selecting: true, ids: empty, targetLabel: label });
  },
  exit() {
    if (!snapshot.selecting) return;
    emit({ selecting: false, ids: empty, targetLabel: null });
  },
  toggle(id: string) {
    if (!snapshot.selecting) return;
    const next = new Set(snapshot.ids);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    emit({ ids: next });
  },
  /**
   * Apply the target label (set by `startForLabel`) to every selected note in
   * a single request. Resolves the selected notes from the list cache (they
   * were selected from the visible list), does the optimistic update, then
   * POSTs once. `add` is the safe, non-destructive default.
   */
  async applyLabel(add = true) {
    const label = snapshot.targetLabel;
    if (!label || snapshot.ids.size === 0) return;
    const ids = [...snapshot.ids];
    const notes = ids
      .map((id) => workspace.cachedNote(id)?.note)
      .filter((note): note is Note => Boolean(note));
    try {
      const count = await workspace.applyLabelBatch(notes, label, add);
      toast.success(
        tr(add ? "{0} added to {1} notes" : "{0} removed from {1} notes", label.name, count),
        { duration: 4000 },
      );
      this.exit();
    } catch (error) {
      toast.error(errorMessage(error), {
        duration: Infinity,
        action: {
          label: tr("Retry"),
          onClick: () => void this.applyLabel(add),
        },
      });
    }
  },
};
export function useSelection() {
  return useSyncExternalStore(subscribe, getSnapshot);
}
