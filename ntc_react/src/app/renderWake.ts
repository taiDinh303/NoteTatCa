import { healthUrl, pingHealth } from "../application/connection";

// Render free tier spins the API down after 15 minutes idle; the next request
// then pays a ~1 minute platform wake-up. We can't make that platform-level
// resume itself faster, but we CAN start it as early as possible so it
// overlaps with the user's time on the page instead of blocking their first
// real action.
//
// The health URL is derived the same way runtime.ts builds the ApiClient base
// (VITE_API_BASE_URL, defaulting to the same-origin "/api/v1"), so this module
// stays independent of the heavy app/runtime graph (IndexedDB, guest store) and
// is safe to import from main.tsx and from the node test environment.

const url = healthUrl(
  (import.meta.env as { VITE_API_BASE_URL?: string } | undefined)
    ?.VITE_API_BASE_URL || "/api/v1",
);
let armed = false;

function wake() {
  void pingHealth(url);
}

export function primeRenderWake() {
  if (armed || typeof window === "undefined") return;
  armed = true;
  wake();
  // Re-wake whenever the user returns to the tab. A hidden->visible transition
  // is the moment a sleeping API is most likely about to be needed, so this is
  // where overlapping the platform resume matters most.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") wake();
  });
  window.addEventListener("focus", wake);
}
