import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useTheme } from "./useTheme";

const key = "ntc.workspace.bg.v1";
const event = "ntc:workspace-bg-change";

export type BackgroundPreset = {
  id: string;
  light?: string;
  dark?: string;
};

export const backgroundPresets: BackgroundPreset[] = [
  { id: "default" },
  { id: "cream", light: "#f8f4ec", dark: "#23201a" },
  { id: "sage", light: "#edf1ec", dark: "#1d211d" },
  { id: "lavender", light: "#f1eff6", dark: "#201f27" },
  { id: "sand", light: "#f6f1e8", dark: "#242019" },
  { id: "ocean", light: "#e8f0f4", dark: "#1a2126" },
  { id: "blush", light: "#f5e9ec", dark: "#241d1f" },
  { id: "stone", light: "#ececf0", dark: "#1d1e22" },
];

function isImage(value: string) {
  return value.startsWith("data:image/") || value.startsWith("http");
}

function current() {
  try {
    const v = localStorage.getItem(key);
    if (!v) return "default";
    if (backgroundPresets.some((p) => p.id === v)) return v;
    if (/^#[\da-f]{6}$/i.test(v) || isImage(v)) return v;
    return "default";
  } catch {
    return "default";
  }
}

function subscribe(fn: () => void) {
  function onStorage(e: StorageEvent) {
    if (e.key === key || e.key === null) fn();
  }
  window.addEventListener(event, fn);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(event, fn);
    window.removeEventListener("storage", onStorage);
  };
}

export function useWorkspaceBackground() {
  const { theme } = useTheme();
  const value = useSyncExternalStore(subscribe, current);
  const set = useCallback((next: string) => {
    try {
      localStorage.setItem(key, next);
    } catch {
      /* Storage unavailable: the change still applies in this tab. */
    }
    window.dispatchEvent(new Event(event));
  }, []);

  useEffect(() => {
    const preset = backgroundPresets.find((p) => p.id === value);
    const image = !preset && isImage(value);
    const color = preset
      ? theme === "dark"
        ? preset.dark
        : preset.light
      : image
        ? `url(${value})`
        : value;
    if (color) document.documentElement.style.setProperty("--canvas", color);
    else document.documentElement.style.removeProperty("--canvas");
    document.documentElement.dataset.bgImage = image ? "1" : "";
  }, [value, theme]);

  return { background: value, presets: backgroundPresets, set };
}

export function isBackgroundImage(value: string) {
  return isImage(value);
}
