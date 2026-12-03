import { useEffect, useState, useSyncExternalStore } from "react";
import { Link, NavLink, useNavigate, useLocation, useSearchParams } from "react-router-dom";
import {
  FileText,
  Settings,
  Trash2,
  LifeBuoy,
  Tag,
  Bell,
  ArrowLeft,
} from "lucide-react";
import { useAuth, useLabels } from "../../shared/hooks";
import { t as tr, useLanguage } from "../../shared/i18n";
import { SidebarLabels } from "../labels/SidebarLabels";
import { warmSettings } from "../settings/warmSettings";
import {
  enterHiddenContext,
  leaveHiddenContext,
  vaultCount,
  vaultListCountKey,
  vaultCache,
  subscribeVaultCounts,
  vaultCountsVersion,
} from "./vaultRuntime";
import type { Note, Page } from "../../domain/models";

// One hidden-notes total (pageSize=1) feeds the sidebar count badges. It is
// cached in the vault client, so re-renders are free and the value is only
// fetched once per trash scope; the effect writes state from the async
// callback, never synchronously.
function useVaultListCount(trash: boolean) {
  const version = useSyncExternalStore(subscribeVaultCounts, vaultCountsVersion);
  const [count, setCount] = useState<number | undefined>(() =>
    vaultCache.getQueryData<Page<Note>>(vaultListCountKey(trash))?.totalItems,
  );
  useEffect(() => {
    let live = true;
    void vaultCount(trash).then((value) => {
      if (live && value !== undefined) setCount(value);
    });
    return () => {
      live = false;
    };
  }, [trash, version]);
  return count;
}

export function HiddenSidebar({
  onLabels,
  onNavigate,
  mobile = false,
}: {
  onLabels: () => void;
  onNavigate: () => void;
  mobile?: boolean;
}) {
  useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const auth = useAuth();
  const guestMode = auth.status === "guest";
  const [params] = useSearchParams();
  const trashActive = params.get("trash") === "1";
  const labelActive = Boolean(params.get("label"));

  const query = useLabels();
  const allLabels = query.data?.pages.flatMap((p) => p.items) ?? [];
  const allCount = useVaultListCount(false);
  const trashCount = useVaultListCount(true);

  const exitHidden = () => {
    leaveHiddenContext();
    navigate("/notes", { replace: true });
    onNavigate();
  };

  return (
    <>
      {/* Primary nav — mirrors main sidebar items/positions, hidden-scoped */}
      <nav className="primary-nav" aria-label={tr("Hidden notes")}>
        <Link
          to="/hidden-notes"
          onClick={onNavigate}
          className={!trashActive && !labelActive ? "active" : ""}
        >
          <FileText size={19} />
          {tr("All notes")}
          {typeof allCount === "number" ? (
            <span className="nav-count" aria-hidden="true">
              {allCount}
            </span>
          ) : null}
        </Link>
        <Link
          to="/hidden-notes?trash=1"
          onClick={onNavigate}
          className={trashActive ? "active" : ""}
        >
          <Trash2 size={19} />
          {tr("Trash")}
          {typeof trashCount === "number" ? (
            <span className="nav-count" aria-hidden="true">
              {trashCount}
            </span>
          ) : null}
        </Link>
      </nav>

      {/* Labels section — shared with main sidebar, hidden-scoped links */}
      <button
        className="sidebar-section-heading labels-heading"
        type="button"
        aria-label={tr("Manage labels")}
        onClick={() => {
          onLabels();
          onNavigate();
        }}
      >
        <span>{tr("YOUR LABELS")}</span>
        <Tag size={14} />
      </button>
      <SidebarLabels
        labels={allLabels}
        onNavigate={onNavigate}
        labelPath={(label) => `/hidden-notes?label=${label.id}`}
        manualActive={(label) => params.get("label") === label.id}
      >
        {allLabels.length === 0 ? (
          <p className="sidebar-hint">
            {tr("A place for every kind of idea.")}
          </p>
        ) : null}
        {query.hasNextPage ? (
          <button
            className="sidebar-more"
            onClick={() => void query.fetchNextPage()}
          >
            {tr("Load more labels")}
          </button>
        ) : null}
      </SidebarLabels>

      {/* Bottom — mirrors main sidebar; Settings/Notif/Help stay in the hidden
          area (the shell keeps showing this sidebar on those pages), and Exit
          sits as a nav-style item just above the footer. */}
      <div className="sidebar-bottom">
        {!guestMode ? (
          <>
            <NavLink
              className={`settings-link ${location.pathname.startsWith("/settings") ? "active" : ""}`}
              to={mobile ? "/settings" : "/settings/account"}
              end
              onPointerEnter={warmSettings}
              onFocus={warmSettings}
              onClick={() => {
                enterHiddenContext();
                onNavigate();
              }}
            >
              <Settings size={18} />
              {tr("Settings")}
            </NavLink>
            <NavLink
              to="/notifications"
              className={`settings-link ${location.pathname === "/notifications" ? "active" : ""}`}
              onClick={() => {
                enterHiddenContext();
                onNavigate();
              }}
            >
              <Bell size={18} />
              {tr("Notifications")}
            </NavLink>
            <NavLink
              className={`settings-link ${location.pathname === "/help" ? "active" : ""}`}
              to="/help"
              onClick={() => {
                enterHiddenContext();
                onNavigate();
              }}
            >
              <LifeBuoy size={18} />
              {tr("Help & feedback")}
            </NavLink>
          </>
        ) : null}
        <button
          type="button"
          className="hidden-sidebar-exit settings-link"
          onClick={exitHidden}
        >
          <ArrowLeft size={18} />
          <span>{tr("Exit hidden mode")}</span>
        </button>
        <div className="sidebar-footer">
          {tr("A little space. All yours.")}
          <span>NoteTatCa</span>
        </div>
      </div>
    </>
  );
}
