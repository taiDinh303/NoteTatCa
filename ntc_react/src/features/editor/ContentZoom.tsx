import { useMobileLayout } from "../../shared/useMobileLayout";
import { useContext, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { Hand, Minus, Plus, RotateCcw } from "lucide-react";
import { IconButton } from "../../shared/ui";
import { t as tr, useLanguage } from "../../shared/i18n";
import "./ContentZoom.css";
import { ContentZoomSession } from "./contentZoomSession";
import { NoteSurfaceVisibility } from "./noteSurfaceVisibility";

const clamp = (value: number) => Math.min(300, Math.max(50, value));

// Scale a fixed-width document, so gestures never reflow paragraphs or edit marks.
export default function ContentZoom({ children }: { children: ReactNode }) {
  const mobile = useMobileLayout();
  return <DesktopContentZoom mobile={mobile}>{children}</DesktopContentZoom>;
}
function DesktopContentZoom({
  children,
  mobile,
}: {
  children: ReactNode;
  mobile: boolean;
}) {
  useLanguage();
  const viewport = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const change = useRef<(value: number) => void>(() => {});
  const synchronizeLayout = useRef<() => void>(() => {});
  const session = useContext(ContentZoomSession);
  // Portal children mount while the persistent host is display:none. Subscribe
  // to reveal so even memoized View content measures the real width pre-paint.
  const surfaceVisible = useContext(NoteSurfaceVisibility);
  const savedPercent = session?.percent;
  const savedScroll = session?.scroll;
  const hand = useRef(false);
  const [handEnabled, setHandEnabled] = useState(false);
  const [percent, setPercent] = useState(() =>
    Math.round(savedPercent?.current ?? 100),
  );
  useLayoutEffect(() => {
    const view = viewport.current!;
    const space = stage.current!;
    const document = layer.current!;
    let current = mobile ? 100 : (savedPercent?.current ?? 100);
    let target = current;
    let frame = 0;
    let timer = 0;
    let width = view.clientWidth;
    let height = document.offsetHeight;
    let restoreScroll = savedScroll ? { ...savedScroll.current } : undefined;
    let restoreHeight = -1;
    let stableRestoreFrames = 0;
    // Vertical-rail gate: the axis stays closed (`overflow-y: hidden`) until a
    // too-tall document has *settled*, then reopens (`auto`). Opening is
    // debounced: a View<->Edit toggle briefly reports a stale, too-tall stage
    // (the toolbar mounts, fonts/images reflow) and that transient spans many
    // frames, so a single overflow frame must never open the rail. Instead the
    // rail opens only once overflow has held for `RAIL_SETTLE` ms with no
    // further geometry change, and closes the instant content fits. A short
    // note settles to fit, so its settle-timer never sees overflow and the
    // rail never appears -> no flash. A long note opens once the mount has
    // settled (also what makes a saved scroll position restorable).
    // How long the overflowing geometry must stay *unchanged* before the
    // vertical rail is allowed to open. A View<->Edit toggle churns the height
    // for up to ~500ms (toolbar mount, ProseMirror init, font settle, viewport
    // shrink) and the timer is re-armed on every geometry change, so it only
    // fires once that churn stops. A short note settles to "fits" (immediate
    // close) so the re-check at fire time fails and the rail never appears ->
    // no flash; a genuinely long note still overflows at settle time, so the
    // rail opens. 500ms comfortably outlasts the observed transient.
    const RAIL_SETTLE = 500;
    let overflowOpen = false;
    let railArmedKey = -1;
    let railSettleTimer = 0;
    let anchor:
      { x: number; y: number; docX: number; docY: number } | undefined;
    let pinch: { ids: number[]; distance: number; base: number } | undefined;
    let safariBase: number | undefined;
    function point(clientX: number, clientY: number) {
      const rect = view.getBoundingClientRect();
      const scale = rect.width / view.clientWidth || 1;
      return {
        x: (clientX - rect.left) / scale,
        y: (clientY - rect.top) / scale,
      };
    }
    function setAnchor(x: number, y: number) {
      anchor = {
        x,
        y,
        docX: (view.scrollLeft + x) / (current / 100),
        docY: (view.scrollTop + y) / (current / 100),
      };
    }
    function setScrollable(key: number, overflows: boolean) {
      // Closing is instant (content now fits). Opening is gated on *settled*
      // geometry: the timer is re-armed on every overflow paint, so it only
      // fires once height/scale have stopped changing for RAIL_SETTLE. A
      // View<->Edit toggle churns the height for a few hundred ms, so the
      // rail never opens in the middle of that churn; a short note settles to
      // "fits" (immediate close) and a long note opens the moment it stabilizes.
      if (!overflows) {
        window.clearTimeout(railSettleTimer);
        railSettleTimer = 0;
        if (overflowOpen) {
          overflowOpen = false;
          view.dataset.scrollable = "false";
        }
        return;
      }
      if (overflowOpen) return;
      if (key !== railArmedKey) {
        // Geometry just changed: restart the settle window.
        window.clearTimeout(railSettleTimer);
        railArmedKey = key;
        railSettleTimer = window.setTimeout(() => {
          railSettleTimer = 0;
          // Re-check: the document must still overflow and still be settled.
          if (height * (current / 100) > view.clientHeight + 1) {
            overflowOpen = true;
            view.dataset.scrollable = "true";
          }
        }, RAIL_SETTLE);
      }
    }
    function paint() {
      frame = 0;
      current = target;
      const scale = current / 100;
      height = document.offsetHeight;
      document.style.transform = `scale(${scale})`;
      space.style.width = `${width * scale}px`;
      space.style.height = `${height * scale}px`;
      // Gate the vertical rail before restoring scroll: a `scrollTop` write is
      // ignored while the axis is closed. Closing is immediate; opening is
      // gated on settled geometry (`setScrollable`, keyed to height/scale/
      // clientHeight) so a transient too-tall stage after a View<->Edit
      // toggle never flashes the rail.
      const overflows = height * scale > view.clientHeight + 1;
      setScrollable(height * 1_000_000 + current * 100 + Math.round(view.clientHeight), overflows);
      if (restoreScroll && document.querySelector(".rich-editor")) {
        stableRestoreFrames =
          restoreHeight === height ? stableRestoreFrames + 1 : 0;
        restoreHeight = height;
        if (
          height * scale >= restoreScroll.top + view.clientHeight ||
          stableRestoreFrames >= 2
        ) {
          view.scrollLeft = mobile ? 0 : restoreScroll.left;
          view.scrollTop = restoreScroll.top;
          restoreScroll = undefined;
          rememberScroll();
        } else schedule();
      }
      if (anchor) {
        view.scrollLeft = anchor.docX * scale - anchor.x;
        view.scrollTop = anchor.docY * scale - anchor.y;
        anchor = undefined;
      }
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(paint);
    }
    function update(value: number) {
      if (mobile || !Number.isFinite(value)) return;
      target = clamp(value);
      if (savedPercent) savedPercent.current = target;
      document.style.willChange = "transform";
      schedule();
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        document.style.willChange = "auto";
        if (Math.round(target) === 100) { hand.current = false; setHandEnabled(false); }
      setPercent(Math.round(target));
      }, 120);
    }
    change.current = (value) => {
      setAnchor(view.clientWidth / 2, view.clientHeight / 2);
      update(value);
      if (Math.round(target) === 100) { hand.current = false; setHandEnabled(false); }
      setPercent(Math.round(target));
    };
    const resize = () => {
      const nextWidth = view.clientWidth;
      // The portal mounts under display:none and can be hidden again before
      // observer cleanup. Never turn that absence of layout into a 0px document.
      if (nextWidth <= 0) return;
      width = nextWidth;
      document.style.width = `${width}px`;
      document.style.minHeight = `${view.clientHeight}px`;
      height = document.offsetHeight;
      // Toolbar/footer changes must settle the scroll extent before paint,
      // not leave the previous mode's height until the next animation frame.
      if (frame) cancelAnimationFrame(frame);
      paint();
    };
    synchronizeLayout.current = resize;
    const observer = new ResizeObserver(resize);
    observer.observe(view);
    observer.observe(document);
    resize();
    function rememberScroll() {
      // Mobile has no document zoom/pan. Keep focus restoration or a slightly
      // diagonal swipe from retaining a horizontal offset from desktop layout.
      if (mobile && view.scrollLeft !== 0) view.scrollLeft = 0;
      if (savedScroll && !restoreScroll)
        savedScroll.current = { left: view.scrollLeft, top: view.scrollTop };
    }
    view.addEventListener("scroll", rememberScroll, { passive: true });
    function wheel(event: WheelEvent) {
      if (mobile) return;
      if (
        !(event.ctrlKey || event.metaKey) ||
        !event.deltaY ||
        !event.cancelable
      )
        return;
      event.preventDefault();
      const p = point(event.clientX, event.clientY);
      setAnchor(p.x, p.y);
      const unit =
        event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? view.clientHeight
            : 1;
      update(target * Math.exp(-event.deltaY * unit * 0.001));
    }
    const distance = (a: Touch, b: Touch) =>
      Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    function start(event: TouchEvent) {
      if (mobile) return;
      pinch = undefined;
      if (event.touches.length !== 2 || !event.cancelable) return;
      event.preventDefault();
      const [a, b] = Array.from(event.touches);
      const span = distance(a, b);
      if (span)
        pinch = {
          ids: [a.identifier, b.identifier],
          distance: span,
          base: target,
        };
    }
    function move(event: TouchEvent) {
      if (!pinch || event.touches.length !== 2 || !event.cancelable) return;
      const a = Array.from(event.touches).find(
        (t) => t.identifier === pinch!.ids[0],
      );
      const b = Array.from(event.touches).find(
        (t) => t.identifier === pinch!.ids[1],
      );
      if (!a || !b) return;
      event.preventDefault();
      const p = point((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
      setAnchor(p.x, p.y);
      update((pinch.base * distance(a, b)) / pinch.distance);
    }
    function end() {
      pinch = undefined;
    }
    function gestureStart(event: Event) {
      if (mobile) return;
      if (!event.cancelable) return;
      event.preventDefault();
      safariBase = target;
    }
    function gestureChange(event: Event) {
      if (!event.cancelable) return;
      event.preventDefault();
      const scale = (event as Event & { scale?: number }).scale;
      if (!pinch && safariBase !== undefined && typeof scale === "number") {
        setAnchor(view.clientWidth / 2, view.clientHeight / 2);
        update(safariBase * scale);
      }
    }
    function gestureEnd() {
      safariBase = undefined;
    }
    let drag:
      | {
          id: number;
          x: number;
          y: number;
          left: number;
          top: number;
          scale: number;
        }
      | undefined;
    let dragged = false;
    function pointerDown(event: PointerEvent) {
      dragged = false;
      if (!hand.current || event.pointerType !== "mouse" || event.button !== 0)
        return;
      if (
        event.target instanceof Element &&
        event.target.closest("a,button,input,textarea,select")
      )
        return;
      if (
        view.scrollWidth <= view.clientWidth &&
        view.scrollHeight <= view.clientHeight
      )
        return;
      event.preventDefault();
      dragged = false;
      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        left: view.scrollLeft,
        top: view.scrollTop,
        scale: view.getBoundingClientRect().width / view.clientWidth || 1,
      };
      view.setPointerCapture(event.pointerId);
      view.dataset.dragging = "true";
    }
    function pointerMove(event: PointerEvent) {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = (event.clientX - drag.x) / drag.scale;
      const dy = (event.clientY - drag.y) / drag.scale;
      if (Math.hypot(dx, dy) > 3) dragged = true;
      view.scrollLeft = drag.left - dx;
      view.scrollTop = drag.top - dy;
    }
    function pointerEnd(event: PointerEvent) {
      if (!drag || event.pointerId !== drag.id) return;
      drag = undefined;
      delete view.dataset.dragging;
      if (view.hasPointerCapture(event.pointerId))
        view.releasePointerCapture(event.pointerId);
    }
    function click(event: MouseEvent) {
      if (!dragged) return;
      dragged = false;
      event.preventDefault();
      event.stopPropagation();
    }
    const options = { passive: false };
    view.addEventListener("wheel", wheel, options);
    view.addEventListener("touchstart", start, options);
    view.addEventListener("touchmove", move, options);
    view.addEventListener("touchend", end);
    view.addEventListener("touchcancel", end);
    view.addEventListener("gesturestart", gestureStart, options);
    view.addEventListener("gesturechange", gestureChange, options);
    view.addEventListener("gestureend", gestureEnd);
    view.addEventListener("pointerdown", pointerDown);
    view.addEventListener("pointermove", pointerMove);
    view.addEventListener("pointerup", pointerEnd);
    view.addEventListener("pointercancel", pointerEnd);
    view.addEventListener("lostpointercapture", pointerEnd);
    view.addEventListener("click", click, true);
    return () => {
      synchronizeLayout.current = () => {};
      change.current = () => {};
      observer.disconnect();
      view.removeEventListener("scroll", rememberScroll);
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.clearTimeout(railSettleTimer);
      railSettleTimer = 0;
      view.removeEventListener("wheel", wheel);
      view.removeEventListener("touchstart", start);
      view.removeEventListener("touchmove", move);
      view.removeEventListener("touchend", end);
      view.removeEventListener("touchcancel", end);
      view.removeEventListener("gesturestart", gestureStart);
      view.removeEventListener("gesturechange", gestureChange);
      view.removeEventListener("gestureend", gestureEnd);
      view.removeEventListener("pointerdown", pointerDown);
      view.removeEventListener("pointermove", pointerMove);
      view.removeEventListener("pointerup", pointerEnd);
      view.removeEventListener("pointercancel", pointerEnd);
      view.removeEventListener("lostpointercapture", pointerEnd);
      view.removeEventListener("click", click, true);
    };
  }, [savedPercent, savedScroll, mobile]);
  // React mode changes can resize the toolbar before ResizeObserver delivery.
  // Settle that commit synchronously, ahead of the next browser frame.
  useLayoutEffect(() => { if (surfaceVisible) synchronizeLayout.current(); });
  function commit(input: HTMLInputElement) {
    const value = input.value.trim() ? Number(input.value) : NaN;
    if (Number.isFinite(value)) change.current(value);
    input.value = String(
      Number.isFinite(value) ? Math.round(clamp(value)) : percent,
    );
  }
  const toggleHand = () => {
    hand.current = !hand.current;
    setHandEnabled(hand.current);
  };
  const handButton = percent !== 100 ? (
    <IconButton
      icon={Hand}
      className="content-zoom-pan"
      label={tr("Pan content")}
      aria-pressed={handEnabled}
      active={handEnabled}
      onClick={toggleHand}
    />
  ) : null;
  // The editor toolbar exposes a dedicated hand slot next to the magnifier
  // (handTarget). When it's absent (footer/popup view) the hand falls back to
  // the zoom cluster so the pan control is never lost.
  const handInSlot = !!session?.handTarget;
  const controls = (
    <div
      className="content-zoom-controls"
      role="group"
      aria-label={tr("Content zoom")}
    >
      <IconButton
        icon={Minus}
        label={tr("Zoom out content")}
        disabled={percent <= 50}
        onClick={() => change.current(percent - 10)}
      />
      <label className="content-zoom-value">
        <input
          key={percent}
          type="number"
          inputMode="numeric"
          min={50}
          max={300}
          step={10}
          defaultValue={percent}
          aria-label={tr("Content zoom percentage")}
          onBlur={(event) => commit(event.currentTarget)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.blur();
            }
            if (event.key === "Escape")
              event.currentTarget.value = String(percent);
          }}
        />
        <span aria-hidden="true">%</span>
      </label>
      <IconButton
        icon={Plus}
        className="content-zoom-increase"
        label={tr("Zoom in content")}
        disabled={percent >= 300}
        onClick={() => change.current(percent + 10)}
      />
      {!handInSlot && handButton}
      <IconButton
        icon={RotateCcw}
        className="content-zoom-reset"
        label={tr("Reset content zoom")}
        onClick={() => change.current(100)}
      />
    </div>
  );
  const handSlot =
    handInSlot && handButton
      ? createPortal(handButton, session!.handTarget!)
      : null;
  return (
    <div className="content-zoom">
      <div
        className="content-zoom-viewport"
        data-content-zoom
        data-mobile={mobile}
        data-hand={handEnabled}
        ref={viewport}
      >
        <div className="content-zoom-stage" ref={stage}>
          <div className="content-zoom-layer" ref={layer}>
            {children}
          </div>
        </div>
      </div>
      {!mobile && session?.target
        ? createPortal(controls, session.target)
        : null}
      {handSlot}
    </div>
  );
}
