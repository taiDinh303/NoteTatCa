import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { Palette } from "lucide-react";
import { t as tr, useLanguage } from "../../shared/i18n";
import { IconButton } from "../../shared/ui";
import { BackgroundPicker } from "../../shared/BackgroundPicker";
import "../../shared/BackgroundPicker.css";

// Workspace-wide background picker, one row in the notes toolbar.
export function BackgroundMenu() {
  useLanguage();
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
          className="background-menu"
          side="bottom"
          sideOffset={7}
          align="start"
          collisionPadding={8}
        >
          <BackgroundPicker />
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}
