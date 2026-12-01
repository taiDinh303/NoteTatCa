import { t as tr, useLanguage } from "./i18n";
import { BackgroundPicker } from "./BackgroundPicker";
import "./BackgroundPicker.css";

// Appearance block rendered inside the account (avatar) dropdown, alongside
// the zoom controls: a theme-independent workspace background picker.
export function AppearanceDropdown() {
  useLanguage();
  return (
    <div className="account-background" onPointerDown={(event) => event.stopPropagation()}>
      <span className="account-background-title">{tr("Workspace background")}</span>
      <BackgroundPicker compact />
    </div>
  );
}
