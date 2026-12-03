import { hiddenDraftProtection } from "../../application/hiddenDraftProtection";
import { QueryClient } from "@tanstack/react-query";
import { api, auth, cache, offline, offlineStore } from "../../app/runtime";
import {
  ApiClient,
  ApiError,
  type RequestOptions,
} from "../../infrastructure/http";
import { NotesRepository } from "../../infrastructure/repositories";
import { WorkspaceService } from "../../application/workspace";
import type { Note, NoteDraft, NoteFilter, Page } from "../../domain/models";
import { draftFrom } from "../../domain/models";
const drafts = new Map<
  string,
  { owner: string; note: Note; draft: NoteDraft }
>();
let token: string | undefined;
let owner: string | undefined;
let requests = new AbortController();
const idleLimit = 15 * 60 * 1000;
let lastActivity = 0;
const sessionListeners = new Set<() => void>();
export const subscribeVault = (listener: () => void) => {
  sessionListeners.add(listener);
  return () => {
    sessionListeners.delete(listener);
  };
};
export const isVaultUnlocked = () =>
  !!token &&
  owner === auth.identity() &&
  navigator.onLine &&
  performance.now() - lastActivity < idleLimit;
const changed = () => sessionListeners.forEach((listener) => listener());

// Keep the unlock inside the browser session so re-entering the hidden notes
// page (or reloading the tab) does not force the PIN again. The token is stored
// per-account in sessionStorage, so closing the tab clears it. Idle expiry,
// going offline, or signing out clears it immediately.
const vaultSessionKey = (identity?: string | null) =>
  "ntc.vault.session.v1:" + (identity ?? "");
function persistVaultSession() {
  try {
    if (owner && token)
      sessionStorage.setItem(vaultSessionKey(owner), JSON.stringify({ token }));
  } catch {
    /* Session persistence is best-effort. */
  }
}
export function clearVaultSession(identity?: string | null) {
  try {
    sessionStorage.removeItem(vaultSessionKey(identity ?? owner));
  } catch {
    /* Ignore. */
  }
}
export function restoreVaultSession() {
  const identity = auth.identity();
  if (!identity) return;
  try {
    const raw = sessionStorage.getItem(vaultSessionKey(identity));
    if (!raw) return;
    const data = JSON.parse(raw) as { token?: string };
    if (data.token && navigator.onLine && !token) {
      token = data.token;
      owner = identity;
      lastActivity = performance.now();
      heartbeat = 0;
      changed();
    }
  } catch {
    /* Ignore malformed session data. */
  }
}

// "Change lock" can be requested from the account (avatar) menu. The hidden
// notes page listens and switches into the change-lock flow once unlocked.
let changeLockPending = false;
const changeLockListeners = new Set<() => void>();
export function requestVaultChangeLock() {
  changeLockPending = true;
  for (const listener of changeLockListeners) listener();
}
export function subscribeVaultChangeLock(listener: () => void) {
  changeLockListeners.add(listener);
  return () => {
    changeLockListeners.delete(listener);
  };
}
export function consumePendingChangeLock() {
  const pending = changeLockPending;
  changeLockPending = false;
  return pending;
}
function checkExpiry() {
  if (token && !isVaultUnlocked()) void lockVault();
}
function activity() {
  checkExpiry();
  if (token) lastActivity = performance.now();
}
for (const name of ["pointerdown", "keydown", "pointermove", "touchstart"])
  window.addEventListener(name, activity, { passive: true });
window.addEventListener("focus", checkExpiry);
document.addEventListener("visibilitychange", checkExpiry);
window.addEventListener("focus", checkExpiry);
document.addEventListener("visibilitychange", checkExpiry);
// Closing the tab keeps the unlock in sessionStorage so a reload does not
// force the PIN again. Going offline must fully clear it (the vault is
// online-only).
const softLock = () => {
  token = undefined;
  owner = undefined;
  requests.abort();
  vaultCache.clear();
  changed();
};
window.addEventListener("pagehide", softLock);
const offlineLock = () => {
  void lockVault();
};
window.addEventListener("offline", offlineLock);
let heartbeat = 0;
const sessionTimer = window.setInterval(() => {
  checkExpiry();
  if (token && ++heartbeat % 30 === 0)
    void vaultApi
      .request("/hidden-notes/heartbeat", { method: "POST" })
      .catch(() => lockVault());
}, 1000);
restoreVaultSession();
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    clearInterval(sessionTimer);
    for (const name of ["pointerdown", "keydown", "pointermove", "touchstart"])
      window.removeEventListener(name, activity);
    window.removeEventListener("focus", checkExpiry);
    document.removeEventListener("visibilitychange", checkExpiry);
    window.removeEventListener("pagehide", softLock);
    window.removeEventListener("offline", offlineLock);
    void lockVault();
  });
export const vaultCache = new QueryClient({
  defaultOptions: { queries: { retry: false, gcTime: 15 * 60_000, staleTime: 0 } },
});
export function setVaultToken(value: string) {
  requests.abort();
  vaultCache.clear();
  token = value;
  owner = auth.identity();
  requests = new AbortController();
  lastActivity = performance.now();
  heartbeat = 0;
  persistVaultSession();
  changed();
}
export async function lockVault() {
  const current = token;
  const currentOwner = owner;
  token = undefined;
  owner = undefined;
  requests.abort();
  vaultCache.clear();
  clearVaultSession(currentOwner);
  if (current) changed();
  if (current)
    await api
      .request("/hidden-notes/lock", {
        method: "POST",
        headers: { "X-Note-Vault": current },
      })
      .catch(() => {});
}
export class VaultApi extends ApiClient {
  override request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const current = token;
    if (!current || !isVaultUnlocked())
      return Promise.reject(
        new ApiError(403, {
          code: "VAULT_LOCKED",
          message: "Unlock hidden notes again.",
        }),
      );
    return api
      .request<T>(path, {
        ...options,
        signal: options.signal
          ? AbortSignal.any([options.signal, requests.signal])
          : requests.signal,
        headers: { ...options.headers, "X-Note-Vault": current },
      })
      .then((data) => {
        if (token !== current || !isVaultUnlocked()) throw new DOMException("Vault session changed", "AbortError");
        return data;
      })
      .catch((error) => {
        if (
          error instanceof ApiError &&
          error.status === 403 &&
          error.code === "VAULT_LOCKED"
        )
          void lockVault();
        throw error;
      });
  }
}
export const vaultApi = new VaultApi(api.baseUrl);
class VaultNotes extends NotesRepository {
  override list(filter: NoteFilter, pageNumber = 1, signal?: AbortSignal) {
    return vaultApi.request<Page<Note>>(
      "/hidden-notes?pageNumber=" +
        pageNumber +
        "&pageSize=100" +
        (filter.trash ? "&trash=true" : ""),
      { signal },
    );
  }
  override create(draft: NoteDraft, key: string) {
    return vaultApi.request<Note>("/hidden-notes", {
      method: "POST",
      body: draft,
      headers: { "Idempotency-Key": key },
    });
  }
  override async find(id: string) {
    const note = await super.find(id);
    const pending = drafts.get(id);
    if (
      pending &&
      pending.owner === owner &&
      JSON.stringify(draftFrom(note)) === JSON.stringify(pending.draft)
    ) {
      drafts.delete(id);
      hiddenDraftProtection.set(pending.owner, id, false);
      return note;
    }
    return pending && pending.owner === owner ? pending.note : note;
  }
  override async patch(id: string, draft: NoteDraft, version: string) {
    const note = await super.patch(id, draft, version);
    const pending = drafts.get(id);
    if (
      pending &&
      pending.owner === owner &&
      JSON.stringify(pending.draft) === JSON.stringify(draft)
    ) {
      drafts.delete(id);
      if (owner) hiddenDraftProtection.set(owner, id, false);
    }
    return note;
  }
}
export const vaultNotes = new VaultNotes(vaultApi);
export const vaultWorkspace = new WorkspaceService(
  vaultNotes,
  vaultCache,
  () =>
    owner === auth.identity() ? auth.getSnapshot().session?.userId : undefined,
);
export const vaultScope = {
  hidden: true,
  api: vaultApi,
  notes: vaultNotes,
  workspace: vaultWorkspace,
  offline,
  draftFor: (note: Note) => {
    const pending = drafts.get(note.id);
    return pending && pending.owner === owner ? pending.draft : undefined;
  },
  forgetDraft: (note: Note | undefined) => {
    if (note && owner) {
      drafts.delete(note.id);
      hiddenDraftProtection.set(owner, note.id, false);
    }
  },
  rememberDraft: (note: Note | undefined, draft: NoteDraft) => {
    if (!note || !owner) return;
    if (JSON.stringify(draftFrom(note)) === JSON.stringify(draft))
      drafts.delete(note.id);
    else drafts.set(note.id, { owner, note, draft });
    hiddenDraftProtection.set(owner, note.id, drafts.has(note.id));
  },
};
auth.subscribe(() => {
  for (const [id, pending] of drafts)
    if (pending.owner !== auth.identity()) {
      drafts.delete(id);
      hiddenDraftProtection.set(pending.owner, id, false);
    }
  if (owner && owner !== auth.identity()) void lockVault();
  else if (!token && auth.getSnapshot().status === "authenticated")
    restoreVaultSession();
});
export async function hideNote(id: string) {
  const identity = auth.identity();
  const user = auth.getSnapshot().session?.userId;
  if (!user || offline.getSnapshot().pending)
    throw new Error("Sync your notes before hiding a note.");
  const note = await vaultApi.request<{ version: string }>(`/notes/${id}`);
  await cache.cancelQueries();
  const alreadyExcluded = await offlineStore.change(user, (data) => {
    if (data.pending.length)
      throw new Error("Sync your notes before hiding a note.");
    const previous = data.hiddenIds?.includes(id) ?? false;
    data.hiddenIds = [...new Set([...(data.hiddenIds ?? []), id])];
    data.notes = data.notes.filter((n) => n.id !== id);
    return previous;
  });
  try {
    await vaultApi.request(`/hidden-notes/${id}/visibility`, {
      method: "PATCH",
      body: { version: note.version, hidden: true },
    });
  } catch (error) {
    const definitive =
      error instanceof ApiError &&
      [400, 401, 403, 404, 409, 413, 422, 429].includes(error.status);
    if (definitive && !alreadyExcluded)
      await offlineStore.change(user, (data) => {
        data.hiddenIds = data.hiddenIds?.filter((x) => x !== id);
      });
    else if (auth.identity() === identity) {
      await cache.cancelQueries();
      cache.clear();
    }
    throw error;
  }
  if (auth.identity() !== identity) throw new Error("Account changed");
  await cache.cancelQueries();
  cache.clear();
  // Erase any late snapshot written while the server mutation was in flight.
  await offlineStore.change(user, (data) => {
    data.notes = data.notes.filter((n) => n.id !== id);
  });
}

export async function requireSavedVaultDraft(id: string) {
  const note = await vaultNotes.find(id);
  const pending = drafts.get(id);
  if (pending && pending.owner === owner)
    throw new Error(
      "Save or discard this hidden draft before unhiding the note.",
    );
  return note;
}

export interface VaultStatus { configured: boolean; kind: "pin" | "pattern" | null; emailVerified: boolean; }
const statusKey = () => ["private", auth.getSnapshot().session?.userId, "vault-status"];
export const cachedVaultStatus = () => cache.getQueryData<VaultStatus>(statusKey());
export function saveVaultStatus(value: VaultStatus) { cache.setQueryData(statusKey(), value); }
export function loadVaultStatus() {
  const user = auth.getSnapshot().session?.userId;
  return cache.fetchQuery({ queryKey: statusKey(), staleTime: 300_000, retry: false,
    queryFn: async () => {
      if (!user || auth.getSnapshot().status !== "authenticated") throw new Error("Session changed");
      const data = await api.request<VaultStatus>("/hidden-notes/status");
      if (auth.getSnapshot().session?.userId !== user || auth.getSnapshot().status !== "authenticated") throw new Error("Session changed");
      return data;
    },
  });
}
export const vaultListKey = (trash = false, q = "", page = 1, label = "") => ["vault-list", trash, q, label, page];

// Sidebar count badges read the hidden-notes totalItems for All notes / Trash.
// A tiny pageSize=1 fetch is cached for 60s so the badges are cheap and stable.
export const vaultListCountKey = (trash = false) => ["vault-count", trash];
export const vaultListCountSnapshot = (trash = false) =>
  vaultCache.getQueryData<Page<Note>>(vaultListCountKey(trash))?.totalItems;
const countListeners = new Set<() => void>();
let countVersion = 0;
export function subscribeVaultCounts(listener: () => void) {
  countListeners.add(listener);
  return () => {
    countListeners.delete(listener);
  };
}
export const vaultCountsVersion = () => countVersion;
export async function vaultCount(trash: boolean): Promise<number | undefined> {
  const key = vaultListCountKey(trash);
  const existing = vaultCache.getQueryData<Page<Note>>(key);
  if (existing?.totalItems !== undefined) return existing.totalItems;
  try {
    const page = await vaultApi.request<Page<Note>>(
      `/hidden-notes?pageNumber=1&pageSize=1&trash=${trash}`,
    );
    vaultCache.setQueryData(key, page);
    countVersion++;
    countListeners.forEach((listener) => listener());
    return page.totalItems;
  } catch {
    return undefined;
  }
}

// "Stay in the hidden area" context: Settings/Notifications/Help opened from
// the hidden sidebar keep the hidden sidebar instead of dropping back to the
// main workspace. It is entered on /hidden-notes* and left on the Exit button
// or when navigating to a main content route.
let hiddenContext = false;
const hiddenContextListeners = new Set<() => void>();
export function enterHiddenContext() {
  if (hiddenContext) return;
  hiddenContext = true;
  hiddenContextListeners.forEach((listener) => listener());
}
export function leaveHiddenContext() {
  if (!hiddenContext) return;
  hiddenContext = false;
  hiddenContextListeners.forEach((listener) => listener());
}
export const isHiddenContext = () => hiddenContext;
export function subscribeHiddenContext(listener: () => void) {
  hiddenContextListeners.add(listener);
  return () => {
    hiddenContextListeners.delete(listener);
  };
}
