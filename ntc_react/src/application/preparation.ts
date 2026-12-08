import { InfiniteQueryObserver, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import type { InboxItem, Page, Session } from "../domain/models";
import type {
  AccountRepository,
  AdminRepository,
  InboxRepository,
  LabelsRepository,
  NotesRepository,
  RemindersRepository,
} from "../infrastructure/repositories";
import { isAdministrator } from "./access";

interface PreparationPorts {
  notes: Pick<NotesRepository, "list">;
  labels: Pick<LabelsRepository, "list">;
  reminders: Pick<RemindersRepository, "list">;
  inbox: Pick<InboxRepository, "list" | "count">;
  account: Pick<AccountRepository, "me">;
  admin: Pick<AdminRepository, "stats">;
}
export type PreparationResource =
  | "notes"
  | "trash"
  | "labels"
  | "reminders"
  | "inbox"
  | "unread"
  | "me"
  | "admin-stats";
export interface PreparationTask {
  resource: PreparationResource;
  status: "waiting" | "loading" | "ready" | "error";
}
export interface PreparationSnapshot {
  identity?: string;
  status: "idle" | "loading" | "ready" | "error";
  completed: number;
  total: number;
  pages: number;
  tasks: PreparationTask[];
  error?: unknown;
}
export const WORKSPACE_STALE_TIME = 5 * 60_000;

// The exact checklist the entrance card shows. Kept here (single source of
// truth) so the UI can render the full list from the first frame — each row
// just reports its live status (default "waiting") — instead of the list
// popping in as prepare() runs. That keeps the loading card a constant height
// so it never jumps up/down between the chunk-load and data-gate phases.
export function preparationResources(
  session?: Pick<import("../domain/models").Session, "roles">,
): PreparationResource[] {
  return isAdministrator(session)
    ? ["me", "admin-stats"]
    : ["notes", "trash", "labels", "reminders", "inbox", "unread", "me"];
}

export class WorkspacePreparation {
  private snapshot: PreparationSnapshot = {
    status: "idle",
    completed: 0,
    total: 0,
    pages: 0,
    tasks: [],
  };
  private listeners = new Set<() => void>();
  private controller?: AbortController;
  private flight?: Promise<void>;
  private generation = 0;
  private resumeBackground?: () => void;
  constructor(
    private readonly cache: QueryClient,
    private readonly ports: PreparationPorts,
    private readonly identity: () => string | undefined,
    private readonly backgroundEnabled: () => boolean = () => true,
  ) {}
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private emit(patch: Partial<PreparationSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((listener) => listener());
  }
  reset() {
    this.generation++;
    this.controller?.abort();
    this.flight = undefined;
    this.resumeBackground = undefined;
    this.snapshot = {
      status: "idle",
      completed: 0,
      total: 0,
      pages: 0,
      tasks: [],
    };
    this.listeners.forEach((listener) => listener());
  }
  prepare(session: Session): Promise<void> {
    const identity = this.identity();
    if (
      this.snapshot.identity === identity &&
      this.snapshot.status === "ready"
    ) {
      if (this.backgroundEnabled()) this.resumeBackground?.();
      return Promise.resolve();
    }
    if (this.snapshot.identity === identity && this.flight) return this.flight;
    this.controller?.abort();
    const generation = ++this.generation;
    const controller = (this.controller = new AbortController());
    const key = (resource: string, ...parts: unknown[]) => [
      "private",
      session.userId,
      resource,
      ...parts,
    ];
    const guard = () => {
      controller.signal.throwIfAborted();
      if (generation !== this.generation || identity !== this.identity())
        throw new DOMException("Session changed", "AbortError");
    };
    const markTask = (
      resource: PreparationResource,
      status: PreparationTask["status"],
    ) =>
      this.snapshot.tasks.map((task) =>
        task.resource === resource ? { ...task, status } : task,
      );
    const runTask = async <T>(
      resource: PreparationResource,
      load: () => Promise<T>,
    ) => {
      guard();
      this.emit({ tasks: markTask(resource, "loading") });
      try {
        const value = await load();
        guard();
        this.emit({
          completed: this.snapshot.completed + 1,
          tasks: markTask(resource, "ready"),
        });
        return value;
      } catch (error) {
        if (generation === this.generation && !controller.signal.aborted)
          this.emit({ tasks: markTask(resource, "error") });
        throw error;
      }
    };
    const paged = async <T>(
      resource: "notes" | "labels" | "reminders" | "inbox",
      parts: unknown[],
      load: (page: number, signal: AbortSignal) => Promise<Page<T>>,
      task: PreparationResource = resource,
      allPages = true,
    ) => {
      return runTask(task, async () => {
        // Use the same per-page contract as useInfiniteQuery. A normal fetchQuery
        // returning InfiniteData can be wrapped a second time on an infinite key.
        const options = {
          queryKey: key(resource, ...parts),
          staleTime: WORKSPACE_STALE_TIME,
          retry: false as const,
          networkMode: "always" as const,
          initialPageParam: 1,
          getNextPageParam: (last: Page<T>) =>
            last.hasNextPage ? last.currentPage + 1 : undefined,
          queryFn: async ({
            pageParam,
            signal,
          }: {
            pageParam: number;
            signal: AbortSignal;
          }) => {
            guard();
            const page = await load(
              pageParam,
              AbortSignal.any([signal, controller.signal]),
            );
            guard();
            if (page.currentPage !== pageParam)
              throw new Error(
                "The server returned an unexpected page. Please retry loading.",
              );
            this.emit({ pages: this.snapshot.pages + 1 });
            return page;
          },
        };
        let data: InfiniteData<Page<T>> = await this.cache.fetchInfiniteQuery(options);
        const observer = new InfiniteQueryObserver(this.cache, {
          ...options,
          enabled: false,
        });
        try {
          while (allPages && data.pages.at(-1)?.hasNextPage) {
            guard();
            const result = await observer.fetchNextPage({ throwOnError: true });
            data = result.data!;
          }
          guard();
          return data;
        } finally {
          observer.destroy();
        }
      });
    };
    const single = async <T>(
      resource: "unread" | "me" | "admin-stats",
      load: () => Promise<T>,
    ) => {
      return runTask(resource, () =>
        this.cache.fetchQuery({
          queryKey: key(resource),
          staleTime: WORKSPACE_STALE_TIME,
          retry: false,
          queryFn: async () => {
            const value = await load();
            guard();
            return value;
          },
        }),
      );
    };
    this.emit({
      identity,
      status: "loading",
      completed: 0,
      total: preparationResources(session).length,
      pages: 0,
      tasks: preparationResources(session).map((resource) => ({ resource, status: "waiting" })),
      error: undefined,
    });
    this.flight = (async () => {
      if (isAdministrator(session)) {
        await Promise.all([
          single("me", () => this.ports.account.me()),
          single("admin-stats", () => this.ports.admin.stats()),
        ]);
      } else {
        // Only active notes and labels gate the customer workspace.
        const [active] = await Promise.all([
          paged("notes", [{}], (page, signal) =>
            this.ports.notes.list({}, page, signal),
            "notes",
            false,
          ),
          paged("labels", [], (page, signal) =>
            this.ports.labels.list(page, signal),
          ),
        ]);
        guard();
        for (const note of active.pages.flatMap((page) => page.items)) {
          if (note.userId !== session.userId)
            throw new Error(
              "The server returned an unexpected account. Please sign in again.",
            );
          this.cache.setQueryData(
            key(note.deletedTime ? "trash-note" : "note", note.id),
            note,
          );
          this.cache.setQueryData(
            key("note-reminders", note.id),
            note.reminders,
          );
        }
        guard();
        this.emit({ status: "ready" });
        // Secondary failures belong to their own screens; they never close notes.
        let backgroundStarted = false;
        this.resumeBackground = () => {
          if (backgroundStarted || !this.backgroundEnabled()) return;
          backgroundStarted = true;
          void Promise.allSettled([
            paged(
              "notes",
              [{ trash: true }],
              (page, signal) =>
                this.ports.notes.list({ trash: true }, page, signal),
              "trash",
            ),
            paged("reminders", [], (page, signal) =>
              this.ports.reminders.list(page, signal),
            ),
            (async () => {
              const all = await paged<InboxItem>(
                "inbox",
                [false],
                (page, signal) => this.ports.inbox.list(page, false, signal),
              );
              guard();
              const items = all.pages
                .flatMap((page) => page.items)
                .filter((item) => !item.readAt);
              const totalPages = Math.max(1, Math.ceil(items.length / 50));
              this.cache.setQueryData(key("inbox", true), {
                pages: Array.from({ length: totalPages }, (_, index) => ({
                  items: items.slice(index * 50, (index + 1) * 50),
                  currentPage: index + 1,
                  totalPages,
                  totalItems: items.length,
                  pageSize: 50,
                  hasNextPage: index + 1 < totalPages,
                  hasPreviousPage: index > 0,
                })),
                pageParams: Array.from(
                  { length: totalPages },
                  (_, index) => index + 1,
                ),
              });
              await single("unread", () => this.ports.inbox.count());
            })(),
            single("me", () => this.ports.account.me()),
          ]);
        };
        this.resumeBackground();
      }
      guard();
      this.emit({ status: "ready" });
    })()
      .catch(async (error) => {
        if (generation === this.generation) {
          controller.abort();
          await this.cache.cancelQueries({
            queryKey: ["private", session.userId],
          });
          if (generation === this.generation)
            this.emit({
              status: "error",
              error,
              tasks: this.snapshot.tasks.map((task) =>
                task.status === "loading"
                  ? { ...task, status: "waiting" }
                  : task,
              ),
            });
        }
        throw error;
      })
      .finally(() => {
        if (generation === this.generation) this.flight = undefined;
      });
    return this.flight;
  }
}
