import { t as tr, useLanguage } from "../shared/i18n";
import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";
import {
  Check,
  Circle,
  CircleAlert,
  CloudOff,
  LoaderCircle,
  RefreshCw,
  WifiOff,
} from "lucide-react";
import { auth, cache, connection, preparation } from "./runtime";
import { StartupPresentation } from "./startup-context";
import { useAuth } from "../shared/hooks";
import { loadNoteEditor } from "../features/editor/loadNoteEditor";
import { loadRichEditor } from "../features/editor/loadRichEditor";
import { Button, ErrorBanner } from "../shared/ui";
import { isAdministrator } from "../application/access";
import type {
  PreparationResource,
  PreparationTask,
} from "../application/preparation";
import { preparationResources } from "../application/preparation";

// Minimum time the entrance screen stays up so the 0→100% sweep visibly
// completes. If the data is slower than this, the screen simply waits for it.
const MIN_STARTUP_MS = 1600;

// Shared entry clock. The whole workspace entrance is ONE continuous 0→100%
// sweep. The early placeholder (PreparingScreen, shown while the app chunks or
// the session restore load on F5) and the data gate (WorkspaceReady) both anchor
// to this single epoch, so the bar never resets when the first hands off to the
// second, and it reaches 100% exactly as the workspace becomes enterable.
let entryEpoch = 0;
function markEntryEpoch(now: number = performance.now()) {
  if (!entryEpoch) entryEpoch = now;
}
// 0..1 share of the minimum entry time already elapsed on the shared clock.
function entryFloor(now: number) {
  if (!entryEpoch) entryEpoch = now;
  return Math.min(1, Math.max(0, (now - entryEpoch) / MIN_STARTUP_MS));
}

export function ConnectionFeedback({ children }: { children: ReactNode }) {
  useLanguage();
  const [screens, setScreens] = useState(0);
  const register = useCallback(() => {
    setScreens((count) => count + 1);
    return () => setScreens((count) => count - 1);
  }, []);
  return (
    <StartupPresentation value={register}>
      {children}
      <ConnectionNotice suppressed={screens > 0} />
    </StartupPresentation>
  );
}

export function ConnectionSpinner({ size = 22 }: { size?: number }) {
  useLanguage();
  return (
    <span className="connection-spinner" aria-hidden="true">
      <RefreshCw size={size} />
    </span>
  );
}
export function ConnectionProgress({
  label = tr("Server connection progress"),
}: {
  label?: string;
}) {
  useLanguage();
  return (
    <div
      className="connection-progress"
      role="progressbar"
      aria-label={label}
      aria-valuetext={tr("Waiting for a response")}
    >
      <span />
    </div>
  );
}
const resourceNames: Record<PreparationResource, string> = {
  notes: "notes",
  trash: "trashed notes",
  labels: "labels",
  reminders: "reminders",
  inbox: "inbox",
  unread: "unread count",
  me: "account details",
  "admin-stats": "administration overview",
};
function PreparationTasks({ tasks }: { tasks: PreparationTask[] }) {
  useLanguage();
  return (
    <ul className="startup-tasks" aria-label={tr("Loading tasks")}>
      {tasks.map(({ resource, status }) => {
        const name = tr(resourceNames[resource]);
        const text =
          status === "ready"
            ? tr("{0} ready", name[0].toUpperCase() + name.slice(1))
            : status === "error"
              ? tr("Couldn’t load {0}", name)
              : status === "loading"
                ? tr("Loading {0}…", name)
                : tr("Waiting for {0}…", name);
        return (
          <li key={resource} data-resource={resource} data-status={status}>
            {status === "loading" ? (
              <ConnectionSpinner size={14} />
            ) : status === "ready" ? (
              <Check size={14} aria-hidden="true" />
            ) : status === "error" ? (
              <CircleAlert size={14} aria-hidden="true" />
            ) : (
              <Circle size={12} aria-hidden="true" />
            )}
            <span>{text}</span>
          </li>
        );
      })}
    </ul>
  );
}

function LoadingMark() {
  useLanguage();
  return (
    <div className="startup-mark" aria-hidden="true">
      <span />
      <span />
      <span />
      <b>
        <LoaderCircle size={44} className="spin" />
      </b>
    </div>
  );
}

// Shared loading identity: the amber spinning mark + the amber sweep bar.
// Reuse this in in-app route loads so there is ONE loader look everywhere
// instead of several different spinners flashing in sequence.
export function PageLoader() {
  useLanguage();
  return (
    <div className="page-loader" role="status" aria-busy="true">
      <LoaderCircle size={44} className="spin" />
    </div>
  );
}

// 0→100% entry bar shared by every workspace-entrance screen. It is anchored
// to the single entry clock (markEntryEpoch / entryFloor) and fills smoothly to
// 100% over MIN_STARTUP_MS, then holds. Because both the early placeholder and
// the data gate read the same clock, the sweep is one continuous fill — the bar
// reaches 100% exactly when the workspace becomes enterable, and the handoff
// never restarts or resets it.
function EntryProgress({ label }: { label: string }) {
  const [pct, setPct] = useState(() => {
    const reduced =
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    return reduced ? 100 : Math.round(entryFloor(performance.now()) * 100);
  });
  useEffect(() => {
    // Reduced motion skips the sweep (already at 100% above); the rAF loop only
    // runs when the user wants the visible 0→100% fill.
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;
    let raf = 0;
    const tick = () => {
      const next = Math.round(entryFloor(performance.now()) * 100);
      setPct((prev) => (next > prev ? next : prev));
      if (next < 100) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div
      className="startup-progress-track"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
    >
      <span className="startup-progress-fill entry-fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

// The single workspace-entrance card: a live progress summary + the shared
// 0→100% sweep + the preparing-tasks list + pages count, all reading the
// preparation snapshot. Every entry phase (Suspense chunk-load, auth restore,
// and the data gate) renders THIS ONE card, so F5 / first-load never bounces
// between a short and a detailed design, and the tasks area is height-reserved
// so the card does not grow as tasks load in.
function PreparationDetail() {
  useLanguage();
  const state = useAuth();
  const snapshot = useSyncExternalStore(
    preparation.subscribe,
    preparation.getSnapshot,
  );
  // Always show the full checklist so the card keeps one stable height across
  // every entry phase. Each row reports its live status (default "waiting"),
  // so the list is never blank-then-growing — it only changes status in place.
  const displayTasks = preparationResources(state.session).map((resource) => ({
    resource,
    status:
      snapshot.tasks.find((task) => task.resource === resource)?.status ??
      "waiting",
  }));
  const percent = snapshot.total
    ? Math.round((snapshot.completed / snapshot.total) * 100)
    : 0;
  return (
    <>
      <div className="startup-progress-summary">
        <span role="status">
          {snapshot.total
            ? tr(
                "{0} of {1} collections ready",
                snapshot.completed,
                snapshot.total,
              )
            : tr("Opening your workspace…")}
        </span>
        {snapshot.total ? <strong>{percent}%</strong> : null}
      </div>
      <EntryProgress label={tr("Workspace loading")} />
      <div className="startup-tasks-region">
        <PreparationTasks tasks={displayTasks} />
        {/* Always present (empty before any page loads) so the card's height
            is constant and it never shifts up/down as pages start arriving. */}
        <small className="startup-pages">
          {snapshot.pages ? (
            <>
              {snapshot.pages}
              {" "}{tr("pages loaded")}
            </>
          ) : null}
        </small>
      </div>
    </>
  );
}

export function PreparingScreen() {
  useLanguage();
  return (
    <StartupScreen title={tr("Preparing your workspace")}>
      <PreparationDetail />
    </StartupScreen>
  );
}
const connectionCopy = (offline: boolean) =>
  offline
    ? tr(
        "You’re offline. Reconnect to continue. Your open draft stays in this tab.",
      )
    : tr(
        "The server may be starting up or temporarily unavailable. We’re checking the connection.",
      );

export function StartupScreen({
  title,
  children,
  busy = true,
}: {
  title: string;
  children?: ReactNode;
  busy?: boolean;
}) {
  useLanguage();
  const register = useContext(StartupPresentation);
  useLayoutEffect(() => register?.(), [register]);
  const network = useSyncExternalStore(
    connection.subscribe,
    connection.getSnapshot,
  );
  return (
    <section className="startup-screen" aria-busy={busy}>
      <div className="startup-card">
        {busy ? <LoadingMark /> : <CloudOff size={42} />}
        <h1>{title}</h1>
        {network.warming || network.problem ? (
          <div role="status">
            <p>{connectionCopy(network.problem === "offline")}</p>
            {network.warming ? (
              <small>
                {tr("Connecting to server… Attempt {0}", network.attempt)}
              </small>
            ) : null}
          </div>
        ) : null}
        {children}
      </div>
    </section>
  );
}

export function WorkspaceReady({ children }: { children: ReactNode }) {
  useLanguage();
  const state = useAuth();
  const snapshot = useSyncExternalStore(
    preparation.subscribe,
    preparation.getSnapshot,
  );
  const [moduleError, setModuleError] = useState<unknown>();
  const [modulesReady, setModulesReady] = useState(false);
  const [clockDone, setClockDone] = useState(false);
  const administrator = isAdministrator(state.session);
  useEffect(() => {
    let active = true;
    const modules = administrator
      ? [
          import("./AdminShell"),
          import("../features/admin/AdminPage"),
          import("../features/settings/SettingsPage"),
        ]
      : [
          import("./AppShell"),
          import("../features/notes/NotesPage"),
          // Finish interactive-note code during workspace preparation, in
          // parallel with data. Once the board is visible clicks need no import.
          loadNoteEditor(),
          loadRichEditor(),
        ];
    void Promise.all(modules)
      .then(() => {
        if (active) setModulesReady(true);
        if (!administrator) {
          void import("../features/reminders/RemindersPage").catch(() => {});
          void import("../features/inbox/InboxPage").catch(() => {});
          void import("../features/settings/SettingsPage").catch(() => {});
          void import("../features/labels/LabelsManager").catch(() => {});
        }
      })
      .catch((error) => {
        if (active) setModuleError(error);
      });
    return () => {
      active = false;
    };
  }, [administrator]);
  useEffect(() => {
    if ((state.status === "authenticated" || state.status === "offline" || state.status === "guest") && state.session)
      void preparation.prepare(state.session).catch(() => {});
  }, [state.status, state.session]);
  const dataReady =
    snapshot.identity === auth.identity() && snapshot.status === "ready";
  // Entry gate. Both the early placeholder (PreparingScreen) and this gate
  // read the same entry clock, so on a fast load the 0→100% sweep always
  // finishes before the list appears; on a slow load the gate just waits for
  // the real data in addition. Reduced motion completes immediately (no
  // visible sweep). This replaces the previous independent 1.6s timer so the
  // sweep never restarts when the placeholder hands off.
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  useEffect(() => {
    markEntryEpoch(performance.now());
    if (reducedMotion) {
      // No visible sweep; still wait a beat so the handoff is not jarring.
      const id = window.setTimeout(() => setClockDone(true), 200);
      return () => window.clearTimeout(id);
    }
    let raf = 0;
    const tick = () => {
      if (entryFloor(performance.now()) >= 1) setClockDone(true);
      else raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion]);
  if (
    dataReady &&
    modulesReady &&
    clockDone
  )
    return children;
  return (
    <StartupScreen
      busy={snapshot.status !== "error" && !moduleError}
      title={
        snapshot.status === "error" || moduleError
          ? tr("Your workspace couldn’t finish loading")
          : administrator
            ? tr("Preparing administration")
            : tr("Preparing your workspace")
      }
    >
      {snapshot.status === "error" || moduleError ? (
        <>
          <ErrorBanner error={moduleError ?? snapshot.error} />
          <div className="startup-actions">
            <Button
              onClick={() => {
                if (moduleError) {
                  window.location.reload();
                  return;
                }
                if (state.session)
                  void preparation.prepare(state.session).catch(() => {});
              }}
            >
              {tr("Try again")}
            </Button>
            <Button variant="ghost" onClick={() => void auth.logout()}>
              {tr("Sign out")}
            </Button>
          </div>
        </>
      ) : (
        <PreparationDetail />
      )}
      {!administrator && !moduleError ? (
        // Reserved-height slot so the transient "Preparing note tools…" line
        // never grows or collapses the card when the modules finish loading.
        <p className="startup-modules-hint" role="status">
          {modulesReady ? null : tr("Preparing note tools…")}
        </p>
      ) : null}
    </StartupScreen>
  );
}

function ConnectionNotice({ suppressed }: { suppressed: boolean }) {
  useLanguage();
  const network = useSyncExternalStore(
    connection.subscribe,
    connection.getSnapshot,
  );
  const loading = useSyncExternalStore(
    preparation.subscribe,
    preparation.getSnapshot,
  );
  const state = useAuth();
  const [retrying, setRetrying] = useState(false);
  useEffect(() => {
    const offline = () => connection.reportOffline();
    const online = () => {
      if (auth.getSnapshot().status === "guest") return;
      // Revalidate reads only. A failed save still requires the explicit Retry save action.
      void connection
        .ensureReady()
        .then(() => cache.invalidateQueries({ refetchType: "active" }))
        .catch(() => {});
    };
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    if (!navigator.onLine) offline();
    return () => {
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, []);
  if (
    suppressed ||
    (!!state.session && !isAdministrator(state.session) && loading.status === "ready") ||
    (!network.slow && !network.problem) ||
    loading.status === "loading"
  )
    return null;
  const connecting =
    network.warming || (network.pending > 0 && !network.problem);
  const offline = network.problem === "offline" && !connecting;
  return (
    <aside
      className={`connection-notice ${!state.session ? "connection-notice-auth" : ""}`}
      aria-label={tr("Connection status")}
    >
      {connecting ? (
        <ConnectionSpinner />
      ) : network.problem ? (
        offline ? (
          <WifiOff size={22} />
        ) : (
          <CloudOff size={22} />
        )
      ) : (
        <ConnectionSpinner />
      )}
      <div role="status" className="connection-details">
        <strong>
          {offline
            ? tr("You’re offline")
            : network.problem && !network.warming
              ? tr("Connection interrupted")
              : tr("Connecting to NoteTatCa…")}
        </strong>
        <p>{connectionCopy(offline)}</p>
        {connecting ? (
          <>
            <small className="connection-step">
              {network.warming
                ? tr("Connecting to server… Attempt {0}", network.attempt)
                : tr("Waiting for response…")}
            </small>
            <ConnectionProgress />
          </>
        ) : null}
      </div>
      {network.problem && !network.warming && state.status !== "unavailable" ? (
        <Button
          variant="secondary"
          busy={retrying}
          onClick={() => {
            setRetrying(true);
            void connection
              .ensureReady()
              .then(() => cache.invalidateQueries({ refetchType: "active" }))
              .catch(() => {})
              .finally(() => setRetrying(false));
          }}
        >
          {tr("Reconnect")}
        </Button>
      ) : null}
    </aside>
  );
}
