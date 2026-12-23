import {
  User,
  ShieldCheck,
  Palette,
  Languages,
  EyeOff,
  Monitor,
  type LucideIcon,
} from "lucide-react";

export function settingsLinks(base: string) {
  const preferences = base.startsWith("/admin") ? "/admin/preferences" : base;
  return [
    [base + "/profile", "Profile", User],
    [base + "/account", "Account & security", ShieldCheck],
    [preferences + "/appearance", "Appearance", Palette],
    [preferences + "/language", "Language", Languages],
    [preferences + "/privacy", "Privacy", EyeOff],
    [base + "/sessions", "Active sessions", Monitor],
  ] as [string, string, LucideIcon][];
}
