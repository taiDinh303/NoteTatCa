import { Link, NavLink, useNavigate, useLocation, useSearchParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, FileText, Settings, Trash2, LifeBuoy, Tag, Bell } from "lucide-react";
import { useAuth, useLabels } from "../../shared/hooks";
import { t as tr, useLanguage } from "../../shared/i18n";
import { SidebarLabels } from "../labels/SidebarLabels";
import { warmSettings } from "../settings/warmSettings";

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
  const remindersActive = params.get("reminders") === "1";
  const labelActive = Boolean(params.get("label"));

  const query = useLabels();
  const allLabels = query.data?.pages.flatMap((p) => p.items) ?? [];

  const exitHidden = () => {
    navigate("/notes", { replace: true });
    onNavigate();
  };

  return (
    <>
      {/* Primary nav — mirrors main sidebar items/positions, links to hidden equivalents */}
      <nav className="primary-nav" aria-label={tr("Hidden notes")}>
        <Link
          to="/hidden-notes"
          onClick={onNavigate}
          className={!trashActive && !remindersActive && !labelActive ? "active" : ""}
        >
          <FileText size={19} />
          {tr("All notes")}
        </Link>
        {!guestMode ? (
          <Link
            to="/hidden-notes?reminders=1"
            onClick={onNavigate}
            className={remindersActive ? "active" : ""}
          >
            <CalendarDays size={19} />
            {tr("Reminders")}
          </Link>
        ) : null}
        <Link
          to="/hidden-notes?trash=1"
          onClick={onNavigate}
          className={trashActive ? "active" : ""}
        >
          <Trash2 size={19} />
          {tr("Trash")}
        </Link>
      </nav>

      {/* Labels section — shared with main sidebar */}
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

      {/* Bottom — mirrors main sidebar bottom + Exit hidden mode */}
      <div className="sidebar-bottom">
        {!guestMode ? (
          <>
            <NavLink
              className={`settings-link ${location.pathname.startsWith("/settings") ? "active" : ""}`}
              to={mobile ? "/settings" : "/settings/account"}
              end
              onPointerEnter={warmSettings}
              onFocus={warmSettings}
              onClick={onNavigate}
            >
              <Settings size={18} />
              {tr("Settings")}
            </NavLink>
            <NavLink to="/notifications" className="settings-link" onClick={onNavigate}>
              <Bell size={18} />
              {tr("Notifications")}
            </NavLink>
            <NavLink
              className={`settings-link ${location.pathname === "/help" ? "active" : ""}`}
              to="/help"
              onClick={onNavigate}
            >
              <LifeBuoy size={18} />
              {tr("Help & feedback")}
            </NavLink>
          </>
        ) : null}
        <button
          type="button"
          className="hidden-sidebar-exit"
          onClick={exitHidden}
        >
          <ArrowLeft size={17} />
          <span>{tr("Exit hidden mode")}</span>
        </button>
      </div>
    </>
  );
}
