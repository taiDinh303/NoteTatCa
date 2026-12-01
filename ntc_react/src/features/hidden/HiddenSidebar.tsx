import {
  Link,
  NavLink,
  useNavigate,
  useLocation,
  useSearchParams,
} from "react-router-dom";
import { ArrowLeft, FileText, Settings, Trash2, LifeBuoy } from "lucide-react";
import { useAuth } from "../../shared/hooks";
import { t as tr, useLanguage } from "../../shared/i18n";

export function HiddenSidebar({
  onNavigate,
  mobile = false,
}: {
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
  const exitHidden = () => {
    navigate("/notes", { replace: true });
    onNavigate();
  };
  return (
    <>
      <button type="button" className="hidden-sidebar-exit" onClick={exitHidden}>
        <ArrowLeft size={17} />
        <span>{tr("Exit hidden mode")}</span>
      </button>
      <p className="sidebar-section-heading hidden-sidebar-heading">
        {tr("HIDDEN NOTES")}
      </p>
      <nav className="primary-nav" aria-label={tr("Hidden notes")}>
        <Link
          to="/hidden-notes"
          onClick={onNavigate}
          className={trashActive ? "" : "active"}
        >
          <FileText size={19} />
          {tr("All hidden notes")}
        </Link>
        <Link
          to="/hidden-notes?trash=1"
          onClick={onNavigate}
          className={trashActive ? "active" : ""}
        >
          <Trash2 size={19} />
          {tr("Hidden trash")}
        </Link>
      </nav>
      <div className="sidebar-bottom">
        {!guestMode ? (
          <>
            <NavLink
              className={`settings-link ${
                location.pathname.startsWith("/settings") ? "active" : ""
              }`}
              to={mobile ? "/settings" : "/settings/account"}
              end
              onClick={onNavigate}
            >
              <Settings size={18} />
              {tr("Settings")}
            </NavLink>
            <NavLink to="/help" className="settings-link" onClick={onNavigate}>
              <LifeBuoy size={18} />
              {tr("Help & feedback")}
            </NavLink>
          </>
        ) : null}
      </div>
    </>
  );
}
