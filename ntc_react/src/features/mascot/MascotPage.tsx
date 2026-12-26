import { useContext, useEffect, useRef, useState } from "react";
import { MascotAnimationContext } from "./mascotAnimation";
import { mascotPresetSources } from "./mascotPreference";
import { mascotArtScale, mascotDirectionFrame } from "./mascotGeometry";
import type { CSSProperties } from "react";
import { t as tr, useLanguage } from "../../shared/i18n";
import { X } from "lucide-react";
import "./MascotPage.css";

/*
 * MascotPage — port of nilbuild/page-mascot (MIT, Kamran Ahmed) into
 * NoteTatCa. Renders a chibi character from two 3x3 sprite sheets
 * (head directions + reactions) that follows the cursor and blinks
 * when poked. No chat logic, no external calls — pure local animation.
 *
 * Project artwork: /mascots/ntc-v6/<name>-{directions,reactions}.webp.
 * Whole-frame artwork, dimensions and anchors: docs/MASCOT-ARTWORK.md.
 */

const DIRECTIONS = [
  "up-left",
  "up",
  "up-right",
  "left",
  "center",
  "right",
  "down-left",
  "down",
  "down-right",
] as const;

const REACTIONS = [
  "blink",
  "heart",
  "sparkle",
  "surprised",
  "wink",
  "bashful",
  "sleepy",
  "dizzy",
  "delighted",
] as const;

export type Direction = (typeof DIRECTIONS)[number];
export type Reaction = (typeof REACTIONS)[number];

/* Clockwise from the right, matching atan2 with y pointing down. */
const CLOCKWISE: Direction[] = [
  "right",
  "down-right",
  "down",
  "down-left",
  "left",
  "up-left",
  "up",
  "up-right",
];
const SECTOR = (Math.PI * 2) / CLOCKWISE.length;
const HYSTERESIS = 0.12;
const DEAD_ZONE = 70;

const PAYOFFS: Reaction[] = ["heart", "sparkle", "delighted"];
const BOOP_PAYOFF = 120;
const BOOP_END = 560;
const SQUASH_MS = 420;
const DIZZY_AFTER = 4;
const DIZZY_WINDOW = 1600;
const DIZZY_END = 1100;

const SQUASH: Keyframe[] = [
  { transform: "scale(1, 1)", easing: "ease-in" },
  { transform: "scale(1.10, 0.86)", offset: 0.18, easing: "ease-out" },
  { transform: "scale(0.95, 1.08)", offset: 0.45, easing: "ease-in-out" },
  { transform: "scale(1.03, 0.97)", offset: 0.72, easing: "ease-in-out" },
  { transform: "scale(1, 1)" },
];

function cell(index: number): CSSProperties {
  return {
    backgroundPosition: `${(index % 3) * 50}% ${Math.floor(index / 3) * 50}%`,
  };
}

function wrap(angle: number) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

const layer: CSSProperties = {
  position: "absolute",
  pointerEvents: "none",
  inset: 0,
  backgroundSize: "300% 300%",
  backgroundRepeat: "no-repeat",
};

/* A corrupt local disk-cache entry surfaces as net::ERR_CACHE_READ_FAILURE,
   which makes the mascot sprite sheets silently fail to paint. Re-requesting
   with a cache-buster changes the cache key, so the browser skips the bad
   entry and downloads the sheet fresh. Generated/custom sources are data: URIs
   and never hit the HTTP cache, so they are left untouched. */
function withMascotCacheBust(source: string, bust: number) {
  if (!bust || source.startsWith("data:")) return source;
  const separator = source.includes("?") ? "&" : "?";
  return `${source}${separator}cb=${bust}`;
}

export type MascotPageProps = {
  /** The 3x3 sheet of head directions. A served path, or an imported image. */
  directions: string;
  /** The 3x3 sheet of expressions. */
  reactions: string;
  size?: number;
  className?: string;
  /** What a screen reader calls it. */
  label?: string;
  /** Aligned note sprites stay planted when clicked. */
  disableSquash?: boolean;
  /** Center the art in the box instead of pinning the body's bottom to
      `floors.max`. Used by the round chat face so the chibi is truly
      centered rather than sitting low at the box's bottom edge. */
  centered?: boolean;
  floors?: {
    directions: number[];
    reactions: number[];
    max: number;
    directionsX?: number[];
    reactionsX?: number[];
    directionsTops?: number[];
    reactionsTops?: number[];
  };
};

/* The round chat face sizes the character's body (head→floor, ears/hats
   included) to the face diameter and centers it, so tall ears or hats may
   run past the circular clip while the body always fills it snugly. */
const FACE_FILL = 1;

function centeredFaceBox(
  size: number,
  topF: number | undefined,
  floorF: number | undefined,
  centerF: number | undefined,
) {
  const top = topF ?? 0.4;
  const floor = floorF ?? 0.9;
  const cx = centerF ?? 0.5;
  const bodyH = Math.max(floor - top, 0.01);
  const width = (FACE_FILL * size) / bodyH;
  return {
    left: size / 2 - cx * width,
    top: size / 2 - ((top + floor) / 2) * width,
    width,
    height: width,
  } as CSSProperties;
}

export function MascotPage(props: MascotPageProps) {
  const {
    directions,
    reactions,
    size = 96,
    className = "",
    label = "mascot",
    disableSquash = false,
    floors,
    centered = false,
  } = props;

  const buttonRef = useRef<HTMLButtonElement>(null);
  const squashRef = useRef<HTMLSpanElement>(null);
  const localTimers = useRef<number[]>([]);
  const localBoops = useRef({ count: 0, at: 0 });
  const [localDirection, setLocalDirection] = useState<Direction>("center");
  const [localReaction, setLocalReaction] = useState<Reaction | null>(null);
  const session = useContext(MascotAnimationContext);
  const timersRef = session?.timers ?? localTimers;
  const boopsRef = session?.boops ?? localBoops;
  const direction = session?.direction ?? localDirection;
  const setDirection = session?.setDirection ?? setLocalDirection;
  const reaction = session ? session.reaction : localReaction;
  const setReaction = session?.setReaction ?? setLocalReaction;
  const shared = !!session;
  // All v5 species share a larger square canvas. Draw it at the same pixel
  // density as the old canvas so long ears/hats use headroom, not smaller faces.
  const artSize = size * mascotArtScale(directions);
  const directionFrame = mascotDirectionFrame(
    directions,
    DIRECTIONS.indexOf(direction),
  );
  // Perched note-corner: box is the perched pixel density (artSize ≈ 2× face)
  // and the body is pinned to its floor.
  const perchedBox: CSSProperties = {
    inset: "auto",
    left: (size - artSize) / 2,
    top: (size - artSize) * (floors?.max ?? 0.9),
    width: artSize,
    height: artSize,
  };
  // Centered round face: size the shown frame's body to the face diameter and
  // center it. The box width differs per layer so directions and reactions
  // each fill perfectly; tall ears/hats run past the circular clip on purpose.
  const reactionIndex = REACTIONS.indexOf(reaction ?? "blink");
  const directionsBox = centered
    ? centeredFaceBox(
        size,
        floors?.directionsTops?.[directionFrame],
        floors?.directions?.[directionFrame],
        floors?.directionsX?.[directionFrame],
      )
    : perchedBox;
  const reactionsBox = centered
    ? centeredFaceBox(
        size,
        floors?.reactionsTops?.[reactionIndex],
        floors?.reactions?.[reactionIndex],
        floors?.reactionsX?.[reactionIndex],
      )
    : perchedBox;

  /* Cursor following with hysteresis + dead zone (ported from repo). */
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
      return;
    }

    let sector = -1;
    let pointer: { x: number; y: number } | null = null;
    let frame = 0;

    const aim = () => {
      frame = 0;
      const button = buttonRef.current;
      if (!button || !pointer) return;

      const box = button.getBoundingClientRect();
      const dx = pointer.x - (box.left + box.width / 2);
      const dy = pointer.y - (box.top + box.height / 2);

      if (Math.hypot(dx, dy) < DEAD_ZONE) {
        sector = -1;
        setDirection("center");
        return;
      }

      const angle = Math.atan2(dy, dx);
      if (
        sector !== -1 &&
        Math.abs(wrap(angle - sector * SECTOR)) < SECTOR / 2 + HYSTERESIS
      ) {
        return;
      }

      sector =
        (Math.round(angle / SECTOR) + CLOCKWISE.length) % CLOCKWISE.length;
      setDirection(CLOCKWISE[sector]);
    };

    const schedule = () => {
      // Use the latest pointer once per paint, including on high-frequency mice.
      if (!frame) frame = requestAnimationFrame(aim);
    };
    const onPointerMove = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY };
      schedule();
    };

    window.addEventListener("pointermove", onPointerMove, {
      passive: true,
    });
    window.addEventListener("scroll", schedule, { passive: true, capture: true });
    window.addEventListener("resize", schedule);

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, [setDirection]);

  useEffect(() => {
    if (shared) return;
    const timers = timersRef.current;
    return () => {
      timers.forEach(window.clearTimeout);
    };
  }, [shared, timersRef]);

  const [cacheBust, setCacheBust] = useState(0);
  // Preflight the two sprite sheets. A corrupt local disk cache entry reports
  // net::ERR_CACHE_READ_FAILURE; re-requesting under a new ?cb= cache key
  // skips the bad entry and downloads the sheet fresh.
  useEffect(() => {
    const isHttp = (source: string) => source.startsWith("/mascots/");
    if (!isHttp(directions) && !isHttp(reactions)) return;
    const ok = async (source: string) => {
      if (!source || source.startsWith("data:")) return true;
      return await new Promise<boolean>((resolve) => {
        const probe = new Image();
        probe.onload = () => resolve(true);
        probe.onerror = () => resolve(false);
        probe.src = withMascotCacheBust(source, cacheBust);
      });
    };
    let active = true;
    void Promise.all([ok(directions), ok(reactions)]).then((results) => {
      if (!active || results.every(Boolean) || cacheBust >= 3) return;
      setCacheBust((bust) => bust + 1);
    });
    return () => {
      active = false;
    };
  }, [directions, reactions, cacheBust]);
  const boop = () => {
    timersRef.current.forEach(window.clearTimeout);
    timersRef.current.length = 0;

    const later = (ms: number, next: Reaction | null) => {
      timersRef.current.push(window.setTimeout(() => setReaction(next), ms));
    };

    const now = Date.now();
    const boops = boopsRef.current;
    boops.count = now - boops.at < DIZZY_WINDOW ? boops.count + 1 : 1;
    boops.at = now;

    if (boops.count >= DIZZY_AFTER) {
      boops.count = 0;
      setReaction("dizzy");
      later(DIZZY_END, null);
    } else {
      setReaction("blink");
      later(BOOP_PAYOFF, PAYOFFS[(boops.count - 1) % PAYOFFS.length]);
      later(BOOP_END, null);
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    if (!disableSquash) {
      squashRef.current?.animate(SQUASH, {
        duration: SQUASH_MS,
        easing: "linear",
      });
    }
  };

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={boop}
      aria-label={`Boop the ${label}`}
      className={`mascot-page ${className}`.trim()}
      style={{
        position: "relative",
        display: "block",
        flexShrink: 0,
        width: size,
        height: size,
        padding: 0,
        border: 0,
        background: "transparent",
        appearance: "none",
        cursor: "pointer",
        userSelect: "none",
      }}
    >
      <span
        ref={squashRef}
        style={{
          position: "relative",
          display: "block",
          width: "100%",
          height: "100%",
          transformOrigin: "50% 78%",
        }}
      >
        <span
          className="mascot-directions"
          style={{
            ...layer,
            ...directionsBox,
            backgroundImage: `url(${withMascotCacheBust(directions, cacheBust)})`,
            ...cell(directionFrame),
            transform: centered
              ? undefined
              : floors
                ? `translate(${artSize * (0.5 - (floors.directionsX?.[directionFrame] ?? 0.5))}px, ${artSize * (floors.max - floors.directions[directionFrame])}px)`
                : undefined,
            opacity: reaction ? 0 : 1,
          }}
        />
        {/* Always mounted so the reactions sheet is fetched up front, never on
            the first click. */}
        <span
          className="mascot-reactions"
          style={{
            ...layer,
            ...reactionsBox,
            backgroundImage: `url(${withMascotCacheBust(reactions, cacheBust)})`,
            ...cell(REACTIONS.indexOf(reaction ?? "blink")),
            transform: centered
              ? undefined
              : floors
                ? `translate(${artSize * (0.5 - (floors.reactionsX?.[REACTIONS.indexOf(reaction ?? "blink")] ?? 0.5))}px, ${artSize * (floors.max - floors.reactions[REACTIONS.indexOf(reaction ?? "blink")])}px)`
                : undefined,
            opacity: reaction ? 1 : 0,
          }}
        />
      </span>
    </button>
  );
}

/* Floating wrapper — bottom-right of the customer workspace. */
export function FloatingMascot() {
  const [dismissed, setDismissed] = useState(false);
  useLanguage();
  if (dismissed) return null;
  return (
    <div className="mascot-floating">
      <MascotPage
        {...mascotPresetSources("bunny")}
        size={96}
        label={tr("mascot")}
      />
      <button
        className="mascot-dismiss"
        onClick={() => setDismissed(true)}
        aria-label={tr("Dismiss mascot")}
      >
        <X size={12} />
      </button>
    </div>
  );
}
