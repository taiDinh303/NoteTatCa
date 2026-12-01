import { useEffect, useRef, useState } from "react";
import { Check, ImagePlus } from "lucide-react";
import { t as tr, useLanguage } from "./i18n";
import {
  useWorkspaceBackground,
  isBackgroundImage,
} from "./useWorkspaceBackground";
import "./BackgroundPicker.css";

const presetTitles: Record<string, string> = {
  default: "Default",
  cream: "Cream",
  sage: "Sage",
  lavender: "Lavender",
  sand: "Sand",
  ocean: "Ocean",
  blush: "Blush",
  stone: "Stone",
};

// Swatch + custom color + image upload picker, shared by the notes toolbar
// dropdown and the Appearance settings row.
export function BackgroundPicker({ compact = false }: { compact?: boolean }) {
  useLanguage();
  const { background, presets, set } = useWorkspaceBackground();
  const file = useRef<HTMLInputElement>(null);
  const [color, setColor] = useState(() =>
    background.startsWith("#") ? background : "#f4f1ea",
  );

  const activeTheme =
    document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  const swatch = (id: string) => {
    const preset = presets.find((p) => p.id === id);
    if (!preset) return id;
    return activeTheme === "dark" ? preset.dark : preset.light;
  };
  const imageMode = isBackgroundImage(background);

  function pickImage(event: React.ChangeEvent<HTMLInputElement>) {
    const f = event.target.files?.[0];
    event.target.value = "";
    if (!f) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(f.type) || f.size > 4 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = () => set(String(reader.result));
    reader.readAsDataURL(f);
  }

  useEffect(() => {
    // Keep the color input in sync when selection is reset elsewhere.
    if (!background.startsWith("#")) setColor("#f4f1ea");
  }, [background]);

  return (
    <div className={`background-picker${compact ? " compact" : ""}`}>
      <div
        role="group"
        aria-label={tr("Background colors")}
        className="background-swatches"
      >
        {presets.map((preset) => (
          <button
            key={preset.id}
            type="button"
            aria-pressed={background === preset.id}
            aria-label={tr(presetTitles[preset.id])}
            className={`background-swatch ${background === preset.id ? "selected" : ""}`}
            style={{ background: preset.id === "default" ? "transparent" : swatch(preset.id) }}
            title={tr(presetTitles[preset.id])}
            onClick={() => set(preset.id)}
          >
            {preset.id === "default" ? <span className="background-swatch-default">{tr("Default")}</span> : null}
            {background === preset.id ? <Check size={12} /> : null}
          </button>
        ))}
        <label
          className="background-cell background-color-input"
          title={tr("Custom color")}
        >
          <input
            type="color"
            aria-label={tr("Custom color")}
            value={background.startsWith("#") && !presets.some((p) => p.id === background) ? background : color}
            onChange={(event) => {
              setColor(event.target.value);
              set(event.target.value);
            }}
          />
          {background.startsWith("#") && !presets.some((p) => p.id === background) ? (
            <Check size={12} className="background-cell-check" />
          ) : null}
        </label>
        <button
          type="button"
          className={`background-cell background-image-upload${imageMode ? " active" : ""}`}
          aria-label={imageMode ? tr("Remove background image") : tr("Upload background image")}
          title={imageMode ? tr("Remove background image") : tr("Upload background image")}
          onClick={() => (imageMode ? set("default") : file.current?.click())}
        >
          {imageMode ? (
            <span className="background-image-preview">
              <img src={background} alt="" />
            </span>
          ) : (
            <ImagePlus size={15} />
          )}
        </button>
        <input hidden ref={file} type="file" accept="image/png,image/jpeg,image/webp" onChange={pickImage} aria-label={tr("Upload background image")} />
      </div>
    </div>
  );
}
