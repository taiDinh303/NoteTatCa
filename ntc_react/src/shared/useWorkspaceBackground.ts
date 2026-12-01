import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useTheme } from "./useTheme";

const backgroundKey = "ntc.workspace.bg.v1";
const backgroundEvent = "ntc:workspace-bg-change";

export type BackgroundPreset = {
  id: string;
  // Presets adapt to the active theme; "default" removes the override so the
  // theme's own --canvas wins.
  light?: string;
  dark?: string;
};

// Muted, low-saturation surfaces that keep note cards (which carry their own
// color) readable in both themes.
export const backgroundPresets: BackgroundPreset[] = [
  { id: "default" },
  { id: "cream", light: "#f8f4ec", dark: "#23201a" },
  { id: "sage", light: "#edf1ec", dark: "#1d211d" },
  { id: "lavender", light: "#f1eff6", dark: "#201f27" },
  { id: "sand", light: "#f6f1e8", dark: "#242019" },
];

function currentBackground() {
  try {
    const saved = localStorage.getItem(backgroundKey);
    if (!saved) return "default";
    if (backgroundPresets.some((preset) => preset.id === saved)) return saved;
    return /^#[\da-f]{6}$/i.test(saved) ? saved : "default";
  } catch {
    return "default";
  }
}

function subscribe(onChange: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === backgroundKey || event.key === null) onChange();
  }
  window.addEventListener(backgroundEvent, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(backgroundEvent, onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export function useWorkspaceBackground() {
  const { theme } = useTheme();
  const value = useSyncExternalStore(subscribe, currentBackground);
  const set = useCallback((next: string) => {
    try {
      localStorage.setItem(backgroundKey, next);
    } catch {
      // Without storage the in-tab preference still applies below.
    }
    window.dispatchEvent(new Event(backgroundEvent));
  }, []);

  useEffect(() => {
    const preset = backgroundPresets.find((item) => item.id === value);
    const color = preset
      ? theme === "dark"
        ? preset.dark
        : preset.light
      : value;
    if (color) document.documentElement.style.setProperty("--canvas", color);
    else document.documentElement.style.removeProperty("--canvas");
  }, [value, theme]);

  return { background: value, presets: backgroundPresets, set };
}
