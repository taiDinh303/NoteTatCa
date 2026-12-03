import { useEffect, useRef, type RefObject } from "react";

// Shared far-right, full-window-height thin scroll rail.
//
// All customer content routes (Help, Settings, Preferences, Notifications,
// Reminders) scroll their content inside the shell and expose the same
// far-right, header-overlapping rail that All notes uses. Because the rail is
// a fixed, full-height element at the window's right edge, it lives in exactly
// the same place on every route, so the scrollbar never jumps up/down when
// moving between pages. It mirrors the internal scroller's thumb range and
// scroll offset, and hides itself when the content fits.
export function WindowScrollRail({
  container,
  targetKey,
}: {
  container: RefObject<HTMLElement | null>;
  targetKey: string;
}) {
  const railRef = useRef<HTMLDivElement>(null);
  const rangeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const shell = container.current;
    if (!shell) return;
    const railEl = railRef.current;
    const rangeEl = rangeRef.current;
    if (!railEl || !rangeEl) return;
    // The active scroller: an inner list scroller when present, otherwise the
    // main column. Re-detected on every route (targetKey) change.
    const scrollerEl =
      shell.querySelector<HTMLElement>(".inbox-scroll, .reminders-scroll") ??
      shell.querySelector<HTMLElement>(".workspace-main");
    if (!scrollerEl) return;
    const rail: HTMLDivElement = railEl;
    const range: HTMLDivElement = rangeEl;
    const scroller: HTMLElement = scrollerEl;

    let scrollerFrame = 0;
    function syncRange() {
      const overflow = Math.max(
        0,
        scroller.scrollHeight - scroller.clientHeight,
      );
      range.style.height = `${rail.clientHeight + overflow}px`;
      rail.style.visibility = overflow > 1 ? "visible" : "hidden";
      if (Math.abs(rail.scrollTop - scroller.scrollTop) > 0.5)
        rail.scrollTop = scroller.scrollTop;
    }
    function onRailScroll() {
      if (Math.abs(rail.scrollTop - scroller.scrollTop) > 0.5)
        scroller.scrollTop = rail.scrollTop;
    }
    function onScrollerScroll() {
      if (scrollerFrame) return;
      scrollerFrame = requestAnimationFrame(() => {
        scrollerFrame = 0;
        syncRange();
      });
    }
    const observer = new ResizeObserver(syncRange);
    observer.observe(scroller);
    observer.observe(rail);
    scroller.addEventListener("scroll", onScrollerScroll, { passive: true });
    rail.addEventListener("scroll", onRailScroll, { passive: true });
    syncRange();
    return () => {
      observer.disconnect();
      scroller.removeEventListener("scroll", onScrollerScroll);
      rail.removeEventListener("scroll", onRailScroll);
      cancelAnimationFrame(scrollerFrame);
    };
  }, [container, targetKey]);

  return (
    <div
      ref={railRef}
      className="notes-window-scrollbar"
      aria-hidden="true"
      tabIndex={-1}
    >
      <div ref={rangeRef} />
    </div>
  );
}
