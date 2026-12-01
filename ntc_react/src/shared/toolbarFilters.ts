import { useSyncExternalStore } from "react";

// Whether the two toolbar Selects (filter + sort) are visible. Mirrors the
// note-editing preference pattern; defaults to visible.
const key = "ntc.toolbar.filters.v1";
const event = "ntc:toolbar-filters";
export function toolbarFiltersDefault() {
  try {
    return localStorage.getItem(key) !== "false";
  } catch {
    return true;
  }
}
function subscribe(listener: () => void) {
  window.addEventListener(event, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(event, listener);
    window.removeEventListener("storage", listener);
  };
}
export function useToolbarFiltersPreference() {
  const visible = useSyncExternalStore(subscribe, toolbarFiltersDefault);
  return [visible, () => {
    try {
      localStorage.setItem(key, String(!visible));
      window.dispatchEvent(new Event(event));
    } catch {
      /* Storage unavailable: toggle applies in this tab only. */
    }
  }] as const;
}
