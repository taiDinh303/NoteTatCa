import { useNetworkOnline } from "../shared/useNetworkOnline";
import { useMobileLayout } from "../shared/useMobileLayout";
import { useState } from "react";
import { OfflineControls } from "./OfflineControls";
import { t as tr, useLanguage } from "../shared/i18n";
import { useRef, useSyncExternalStore, Fragment } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  LockKeyhole,
  LogOut,
  Settings,
  RefreshCw,
  LogIn,
  Copy,
  Palette,
  KeyRound,
} from "lucide-react";
import {
  auth,
  offline,
  guest,
} from "./runtime";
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
  const state = useAuth();
  const mobile = useMobileLayout();
  const [reviewSync, setReviewSync] = useState(false);
  const online = useNetworkOnline();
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
          ...(!guestMode && !isAdministrator(state.session) &&
              (!online || state.status === "offline" || syncState.pending > 0 || !!syncState.error)
            ? [
                {
                  label: tr("Review sync"),
                  icon: RefreshCw,
                  action: () => setReviewSync(true),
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
      {reviewSync ? (
        <OfflineControls onClose={() => setReviewSync(false)} />
      ) : null}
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
