import { SettingsNav } from "./SettingsNav";
import { useTheme } from "../../shared/useTheme";
import { useMobileLayout } from "../../shared/useMobileLayout";
import { useNoteFullscreenPreference } from "../../shared/noteFullscreen";
import { useNoteEditingPreference } from "../../shared/noteEditing";
import {
  languages,
  setLanguage,
  useLanguage,
  t as tr,
} from "../../shared/i18n";
import PrivacySettings from "./PrivacySettings";
import { useDisplayZoom } from "../../shared/displayZoom";
import { Minus, Plus, RotateCcw } from "lucide-react";
import "./preferences.css";
import { MascotSettings } from "../mascot/MascotSettings";
import { useDesktopMascots } from "../mascot/desktopMascots";
import type { Theme } from "../../shared/useTheme";
import { BackgroundPicker } from "../../shared/BackgroundPicker";
import "../../shared/BackgroundPicker.css";
import { useToolbarFiltersPreference } from "../../shared/toolbarFilters";

export default function PreferencesPage({
  section,
  administration = false,
}: {
  section: "language" | "privacy" | "appearance";
  administration?: boolean;
}) {
  const { mode, setTheme } = useTheme();
  const mobile = useMobileLayout();
  const [noteFullscreen, toggleNoteFullscreen] = useNoteFullscreenPreference();
  const [noteEditing, toggleNoteEditing] = useNoteEditingPreference();
  const [showFilters, toggleFilters] = useToolbarFiltersPreference();
  const language = useLanguage();
  const desktopMascots = useDesktopMascots();
  const title = tr(
    { language: "Language", privacy: "Privacy", appearance: "Appearance" }[
      section
    ],
  );
  return (
    <section className="preferences-page">
      <SettingsNav base={administration ? "/admin/settings" : "/settings"} />
      <h1 className="sr-only">{title}</h1>
      {section === "language" ? (
        <fieldset className="preferences-list language-options">
          <legend className="sr-only">{tr("App language")}</legend>
          {languages.map(({ code, name }) => (
            <label key={code} className="preferences-row language-option">
              <span lang={code}>{name}</span>
              <input
                type="radio"
                name="app-language"
                value={code}
                checked={language === code}
                onChange={() => setLanguage(code)}
              />
            </label>
          ))}
        </fieldset>
      ) : section === "privacy" ? (
        <PrivacySettings administration={administration} />
      ) : section === "appearance" ? (
        <div className="preferences-list">
          <div className="preferences-row theme-mode-row">
            <span>{tr("Theme")}</span>
            <div className="theme-mode-options" role="radiogroup" aria-label={tr("Theme")}>
              {([
                ["light", tr("Light")],
                ["auto", tr("Match system")],
                ["dark", tr("Dark")],
              ] as [Theme, string][]).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={mode === value}
                  className={`theme-mode-option ${mode === value ? "active" : ""}`}
                  onClick={() => setTheme(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="preferences-row settings-background-row">
            <span>{tr("Workspace background")}</span>
            <BackgroundPicker />
          </div>
          <div className="preferences-row">
            <label htmlFor="toolbar-filters">{tr("Show filter & sort on the notes page")}</label>
            <button
              id="toolbar-filters"
              type="button"
              className="theme-switch"
              role="switch"
              aria-checked={showFilters}
              aria-label={tr("Show filter & sort on the notes page")}
              onClick={toggleFilters}
            >
              <span />
            </button>
          </div>
          {!mobile ? <AppearanceZoomRow /> : null}
          {!administration ? <div className="preferences-row">
            <label htmlFor="note-edit-on-open">{tr("Open notes for editing")}</label>
            <button id="note-edit-on-open" type="button" className="theme-switch" role="switch" aria-label={tr("Open notes for editing")} aria-checked={noteEditing} onClick={toggleNoteEditing}><span /></button>
          </div> : null}
            {!mobile && !administration ? <div className="preferences-row">
              <label htmlFor="note-fullscreen">{tr("Always open notes in full screen")}</label>
              <button id="note-fullscreen" type="button" className="theme-switch" role="switch" aria-label={tr("Always open notes in full screen")} aria-checked={noteFullscreen} onClick={toggleNoteFullscreen}><span /></button>
            </div> : null}
          {!administration && desktopMascots ? <MascotSettings /> : null}
        </div>
      ) : null}
    </section>
  );
}

function AppearanceZoomRow() {
  useLanguage();
  const { percent, change } = useDisplayZoom();
  return (
    <div className="preferences-row appearance-zoom-row">
      <span>{tr("Notes zoom")}</span>
      <div
        className="appearance-zoom-controls zoom-dropdown-controls"
        role="group"
        aria-label={tr("Notes zoom")}
      >
        <button
          type="button"
          className="zoom-step"
          aria-label={tr("Zoom out")}
          disabled={percent <= 50}
          onClick={() => change(Math.max(50, percent - 5))}
        >
          <Minus size={15} />
        </button>
        <div className="zoom-dropdown-number">
          <input
            type="number"
            min={50}
            max={150}
            step={5}
            inputMode="numeric"
            value={percent}
            aria-label={tr("Zoom percentage")}
            onChange={(event) => {
              const raw = Number(event.target.value);
              if (Number.isFinite(raw)) change(Math.min(150, Math.max(50, Math.round(raw))));
            }}
          />
        </div>
        <button
          type="button"
          className="zoom-step"
          aria-label={tr("Zoom in")}
          disabled={percent >= 150}
          onClick={() => change(Math.min(150, percent + 5))}
        >
          <Plus size={15} />
        </button>
        <button
          type="button"
          className="zoom-reset"
          aria-label={tr("Reset")}
          onClick={() => change(100)}
        >
          <RotateCcw size={15} />
        </button>
      </div>
    </div>
  );
}
