import { useSyncExternalStore } from "react";
import type { Label, Note } from "../../domain/models";
import { workspace } from "../../app/runtime";
import { toast } from "sonner";
import { errorMessage } from "../../shared/utils";
import { t as tr } from "../../shared/i18n";
// Shared bulk-label selection state. It lives outside any component so the
// desktop sidebar, the mobile drawer, and the notes list all read the same
// selection: the sidebar's "Select" toggle starts the mode, the cards toggle
// their membership, and clicking a label in the sidebar applies it to every
// selected note in one request.
type Snapshot = {
  selecting: boolean;
  ids: ReadonlySet<string>;
};
const empty = new Set<string>();
let snapshot: Snapshot = { selecting: false, ids: empty };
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
  start() {
    if (snapshot.selecting) return;
    emit({ selecting: true, ids: empty });
  },
  exit() {
    if (!snapshot.selecting) return;
    emit({ selecting: false, ids: empty });
  },
  toggleSelecting() {
    if (snapshot.selecting) this.exit();
    else this.start();
  },
  toggle(id: string) {
    if (!snapshot.selecting) return;
    const next = new Set(snapshot.ids);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    emit({ ids: next });
  },
  /**
   * Apply one label to every selected note in a single request. Resolves the
   * selected notes from the list cache (they were selected from the visible
   * list), does the optimistic update, then POSTs once. `add` is the safe,
   * non-destructive default.
   */
  async applyLabel(label: Label, add = true) {
    const ids = [...snapshot.ids];
    if (ids.length === 0) return;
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
          onClick: () => void this.applyLabel(label, add),
        },
      });
    }
  },
};
export function useSelection() {
  return useSyncExternalStore(subscribe, getSnapshot);
}
