import { useMobileLayout } from "../shared/useMobileLayout";
import { t as tr, useLanguage } from "../shared/i18n";
import { useRef, useState, useSyncExternalStore, Fragment } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  Camera,
  LockKeyhole,
  LogOut,
  Settings,
  LogIn,
  Copy,
  Palette,
  KeyRound,
} from "lucide-react";
import {
  auth,
  offline,
  guest,
  account,
  cache,
  workspace,
} from "./runtime";
import { AvatarCropDialog } from "../features/settings/ProfileMedia";
import type { Me } from "../domain/models";
import { toast } from "sonner";
import { settingsPath, isAdministrator } from "../application/access";
import { requestVaultChangeLock } from "../features/hidden/vaultRuntime";
import { useAuth, useMe } from "../shared/hooks";
import { ActionMenu, Avatar, Modal } from "../shared/ui";
import { LoginForm } from "../features/auth/AuthPage";
import { ZoomDropdown } from "../shared/ZoomMenu";

export function ShellAccountMenu({
  onNavigate,
}: { onNavigate?: () => void } = {}) {
  useLanguage();
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [avatarSource, setAvatarSource] = useState("");
  const state = useAuth();
  const mobile = useMobileLayout();
  const syncState = useSyncExternalStore(
    offline.subscribe,
    offline.getSnapshot,
  );
  const guestData = useSyncExternalStore(guest.subscribe, guest.getSnapshot);
  const guestMode = state.status === "guest";
  const me = useMe();
  const navigate = useNavigate();
  const location = useLocation();
  const inHiddenNotes = location.pathname.startsWith("/hidden-notes");
  const base = settingsPath(state.session);
  const appearancePath = isAdministrator(state.session)
    ? "/admin/preferences/appearance"
    : "/settings/appearance";
  function navigateTo(path: string) {
    void navigate(path);
    onNavigate?.();
  }
  const trigger = useRef<HTMLButtonElement>(null);
  const name =
    me.data?.profile?.fullName ||
    state.session?.fullName ||
    state.session?.givenName ||
    state.session?.userName ||
    tr("Your account");
  const handleAvatarChange = async (value: string) => {
    if (!me.data) return;
    const meData = me.data;
    const profileKey = workspace.key("me");
    const currentOwner = () => auth.getSnapshot().session?.userId === meData.account.id;
    if (!currentOwner()) return;
    let profile = meData.profile;
    if (!profile) {
      profile = await account.profile({ givenName: meData.account.userName.slice(0, 25) }, false);
      if (!currentOwner()) return;
      cache.setQueryData<Me>(profileKey, { ...meData, profile });
    }
    const saved = await account.profile({ version: profile!.version, picture: value || null }, true);
    if (!currentOwner()) return;
    cache.setQueryData<Me>(profileKey, current => current ? { ...current, profile: saved } : { ...meData, profile: saved });
    toast.success(tr("Profile updated"));
  };
  return (
    <>
      {!guestMode && !isAdministrator(state.session) ? (
        <span className="sr-only" role="status">
          {tr(
            syncState.syncing
              ? "Syncing notes…"
              : syncState.pending
                ? "{0} pending changes"
                : "Notes synced",
            syncState.pending,
          )}
        </span>
      ) : null}
      <ActionMenu
        label={tr("Account menu")}
        extra={
          mobile ? undefined : (
            <Fragment>
              <ZoomDropdown />
            </Fragment>
          )
        }
        items={[
          ...(guestMode
            ? [
                {
                  label: tr("Sign in"),
                  icon: LogIn,
                  action: () => {
                    guest.requestImport();
                    navigateTo("/login");
                  },
                },
              ]
            : []),
          ...(!guestMode && !isAdministrator(state.session) && guestData.exists
            ? [
                {
                  label: tr("Copy guest notes"),
                  icon: Copy,
                  action: () => guest.requestImport(),
                },
              ]
            : []),
          ...(!guestMode && !isAdministrator(state.session) && !mobile && !inHiddenNotes
            ? [
                {
                  label: tr("Hidden notes"),
                  icon: LockKeyhole,
                  action: () => navigateTo("/hidden-notes"),
                },
              ]
            : []),
          ...(!guestMode && !isAdministrator(state.session) && inHiddenNotes
            ? [
                {
                  label: tr("Change lock"),
                  icon: KeyRound,
                  action: () => requestVaultChangeLock(),
                },
              ]
            : []),
          ...(!guestMode
            ? [
                {
                  label: tr("Change avatar"),
                  icon: Camera,
                  action: () => {
                    setAvatarSource(me.data?.profile?.picture ?? "");
                    setAvatarOpen(true);
                    onNavigate?.();
                  },
                },
                {
                  label: tr("Appearance"),
                  icon: Palette,
                  action: () => navigateTo(appearancePath),
                },
                {
                  label: tr("Account settings"),
                  icon: Settings,
                  action: () => navigateTo(base + "/profile"),
                },
              ]
            : []),
          {
            label: tr(guestMode ? "Leave guest mode" : "Sign out"),
            icon: LogOut,
            separator: true,
            action: () => navigateTo("/logout"),
          },
        ]}
      >
        <button
          ref={trigger}
          type="button"
          className="avatar-menu"
          aria-label={tr("Account menu")}
        >
          <Avatar
            name={name}
            picture={
              me.data ? me.data.profile?.picture : state.session?.picture
            }
          />
        </button>
      </ActionMenu>
      <AvatarCropDialog
        picture={avatarSource}
        onChange={handleAvatarChange}
        onError={(err) => { toast.error(err instanceof Error ? err.message : tr("Could not update avatar.")); }}
        onBusy={() => {}}
        open={avatarOpen}
        onOpenChange={setAvatarOpen}
      />
    </>
  );
}

export function SessionExpiredDialog({
  administration = false,
}: {
  administration?: boolean;
}) {
  useLanguage();
  const state = useAuth();
  if (state.status !== "expired") return null;
  const description = administration
    ? tr(
        "Your session expired. Sign in again to continue administering NoteTatCa.",
      )
    : tr(
        "Your session expired. Sign in to continue; your current draft stays in this tab.",
      );
  const hint = administration
    ? tr("Your account permissions determine which area opens after sign-in.")
    : tr(
        "Sign in to the same account to keep editing. Switching accounts clears this workspace and local drafts.",
      );
  return (
    <Modal
      open
      onClose={() => {}}
      title={tr("Welcome back")}
      description={description}
    >
      <div className="modal-body">
        <p className="field-hint">{hint}</p>
        <LoginForm onDone={() => {}} />
        <button
          type="button"
          className="text-button"
          onClick={() => {
            void auth.logout();
          }}
        >
          {administration
            ? tr("Sign out")
            : tr("Sign out and discard local drafts")}
        </button>
      </div>
    </Modal>
  );
}
