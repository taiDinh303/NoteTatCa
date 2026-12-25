import { account, auth, cache, workspace } from "../../app/runtime";
import type { DeviceSession, Page } from "../../domain/models";
import { desktopMascotsAvailable } from "../mascot/desktopMascots";
import { currentMascotCharacter } from "../mascot/mascotPreference";

export function warmSettings() {
  void Promise.allSettled([
    import("./SettingsIndex"),
    import("./SettingsPage"),
    import("./PreferencesPage"),
  ]);
  // Public, small preview atlases; no AI calls or generation in the background.
  if (desktopMascotsAvailable())
    void import("../mascot/mascotPreviews").then(module => {
      module.warmMascotPreviews();
      // Preheat the full-resolution sheet of the *selected* character so a
      // Settings switch re-renders the chat face instantly (no lazy fetch).
      module.warmMascotFull(currentMascotCharacter());
    }).catch(() => {});
  if (auth.getSnapshot().status !== "authenticated") return;
  void cache.prefetchQuery({ queryKey: workspace.key("logins"), queryFn: () => account.logins() });
  void cache.prefetchInfiniteQuery({
    queryKey: workspace.key("sessions"),
    queryFn: ({ pageParam }) => account.sessions(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last: Page<DeviceSession>) => last.hasNextPage ? last.currentPage + 1 : undefined,
  });
}
