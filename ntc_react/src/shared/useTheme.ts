import { useEffect, useSyncExternalStore } from "react";

const themeKey = "ntc.theme.v1";
const themeEvent = "ntc:theme-change";

export type Theme = "light" | "dark" | "auto";

function storedTheme(): Theme {
  try {
    const saved = localStorage.getItem(themeKey);
    return saved === "dark" || saved === "auto" ? saved : "light";
  } catch {
    return "light";
  }
}

// "auto" resolves against the OS color scheme at read time; the stored value
// stays "auto" so it keeps following the system across reloads.
function resolved(theme: Theme): "light" | "dark" {
  if (theme !== "auto") return theme;
  return typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function getTheme(): "light" | "dark" {
  return resolved(storedTheme());
}

function setStored(next: Theme) {
  try {
    localStorage.setItem(themeKey, next);
  } catch {
    // The document retains the preference when storage is blocked.
  }
}

function apply(theme: Theme) {
  document.documentElement.dataset.theme = resolved(theme);
}

function subscribe(onChange: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === themeKey || event.key === null) onChange();
  }
  window.addEventListener(themeEvent, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(themeEvent, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

function toggleTheme() {
  const current = storedTheme() === "auto" ? resolved("auto") : storedTheme();
  const next: Theme = current === "dark" ? "light" : "dark";
  apply(next);
  setStored(next);
  window.dispatchEvent(new Event(themeEvent));
}

export function setTheme(next: Theme) {
  apply(next);
  setStored(next);
  window.dispatchEvent(new Event(themeEvent));
}

export function useTheme() {
  const resolvedTheme = useSyncExternalStore(subscribe, getTheme);
  // Track the stored mode (light/dark/auto) as a separate reactive source so
  // every mode switch re-renders the consumer even when the resolved
  // light/dark value is unchanged (e.g. "auto" on a dark OS then "dark").
  const mode = useSyncExternalStore(subscribe, storedTheme);

  // Auto follows the OS scheme while it is the selected mode.
  useEffect(() => {
    if (mode !== "auto") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const follow = () => apply("auto");
    media.addEventListener("change", follow);
    return () => media.removeEventListener("change", follow);
  }, [mode]);

  useEffect(() => {
    document.documentElement.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);

  return {
    theme: resolvedTheme,
    mode,
    toggleTheme,
    setTheme,
  };
}
