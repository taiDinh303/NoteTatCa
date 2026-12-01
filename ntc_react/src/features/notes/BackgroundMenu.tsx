import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { useEffect, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";
import { t as tr, useLanguage } from "../../shared/i18n";
import { IconButton } from "../../shared/ui";
import {
  useWorkspaceBackground,
} from "../../shared/useWorkspaceBackground";
import type { BackgroundPreset } from "../../shared/useWorkspaceBackground";
import "./BackgroundMenu.css";

const presetTitles: Record<BackgroundPreset["id"], string> = {
  default: "Default",
  cream: "Cream",
  sage: "Sage",
  lavender: "Lavender",
  sand: "Sand",
};

// Workspace-wide background picker, one row in the notes toolbar. The
// theme's own canvas stays the default; presets and a custom color override
// it for both themes without touching the note card palette.
export function BackgroundMenu() {
  useLanguage();
  const { background, presets, set } = useWorkspaceBackground();
  const [custom, setCustom] = useState("");
  const [customError, setCustomError] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const activeTheme =
    document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  const swatch = (id: string) => {
    const preset = presets.find((item) => item.id === id);
    if (!preset) return id; // custom hex
    return activeTheme === "dark" ? preset.dark : preset.light;
  };

  function applyCustom() {
    const value = custom.trim().toLowerCase();
    const hex = value.startsWith("#") ? value : `#${value}`;
    if (!/^#([\da-f]{3}|[\da-f]{6})$/.test(hex)) {
      setCustomError(true);
      return;
    }
    setCustomError(false);
    set(hex.length === 4 ? expandHex(hex) : hex);
  }

  function expandHex(hex: string) {
    return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  }

  useEffect(() => {
    if (!customError) return;
    const timer = window.setTimeout(() => setCustomError(false), 2500);
    return () => window.clearTimeout(timer);
  }, [customError]);

  const customActive =
    background.startsWith("#") && !presets.some((preset) => preset.id === background);

  return (
    <Dropdown.Root>
      <Dropdown.Trigger asChild>
        <IconButton
          icon={Palette}
          className="background-trigger"
          label={tr("Workspace background")}
        />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content
          className="background-menu dropdown"
          side="bottom"
          sideOffset={7}
          align="start"
          collisionPadding={8}
        >
          <div
            role="listbox"
            aria-label={tr("Background colors")}
            className="background-swatches"
          >
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                role="option"
                aria-selected={background === preset.id}
                aria-label={tr(presetTitles[preset.id])}
                className={`background-swatch ${background === preset.id ? "selected" : ""}`}
                style={{
                  background:
                    preset.id === "default"
                      ? "transparent"
                      : swatch(preset.id),
                }}
                title={tr(presetTitles[preset.id])}
                onClick={() => set(preset.id)}
              >
                {preset.id === "default" ? (
                  <span className="background-swatch-default">
                    {tr("Default")}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
          <div className="background-custom-row">
            <input
              ref={input}
              value={custom}
              aria-label={tr("Custom color")}
              placeholder={
                customActive ? background : tr("Custom color, like #f4f1ea")
              }
              className={`background-custom ${customError ? "invalid" : ""} ${customActive ? "active" : ""}`}
              onChange={(event) => setCustom(event.target.value)}
              onBlur={() => custom && applyCustom()}
              onKeyDown={(event) => {
                if (event.key === "Enter" && custom) {
                  event.preventDefault();
                  applyCustom();
                }
              }}
            />
            {customActive ? (
              <IconButton
                icon={Check}
                label={tr("Remove custom color")}
                onClick={() => set("default")}
              />
            ) : null}
          </div>
          {customError ? (
            <p className="background-custom-hint" role="alert">
              {tr("Use a hex color like #f4f1ea.")}
            </p>
          ) : null}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}
