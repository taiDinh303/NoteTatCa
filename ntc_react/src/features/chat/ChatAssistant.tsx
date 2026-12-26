import { useEffect, useRef, useState, useCallback } from "react";
import { Maximize, Minimize, Send, X } from "lucide-react";
import {
  mascotPresetSources,
  useMascotPreference,
} from "../mascot/mascotPreference";
import { useMascotFloor } from "../mascot/mascotFloor";
import { useAuth } from "../../shared/hooks";
import { useAccountMascot } from "../mascot/generatedMascot";
import { t as tr, useLanguage } from "../../shared/i18n";
import { useMobileLayout } from "../../shared/useMobileLayout";
import { useChatAssistant, chatTips } from "./helpAnswers";
import { MascotPage } from "../mascot/MascotPage";
import "../mascot/MascotPage.css";
import "./ChatAssistant.css";

type Message = {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  link?: { to: string; label: string };
};

const TIP_INTERVAL = 20_000; // show a tip every 20s
const TIP_DURATION = 6_000; // keep it visible for 6s

export function ChatAssistant() {
  useLanguage();
  const isMobile = useMobileLayout();
  const assistant = useChatAssistant();
  const { enabled, character, customImage } = useMascotPreference();
  const actor = useAuth();
  const { images: generated } = useAccountMascot(
    actor.status === "guest" ? undefined : actor.session?.userId,
    enabled && character === "generated",
  );

  const [open, setOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [tip, setTip] = useState<string | null>(null);
  const [tipVisible, setTipVisible] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const idRef = useRef(0);

  // Determine sprite sources (same logic as NoteMascot)
  const preset =
    character === "custom" || character === "generated" ? "bunny" : character;
  const sources = mascotPresetSources(
    preset as Parameters<typeof mascotPresetSources>[0],
  );
  const targetDirections =
    character === "generated" && generated
      ? generated.directions
      : sources.directions;
  const targetReactions =
    character === "generated" && generated
      ? generated.reactions
      : sources.reactions;

  // Hold the current face on screen until the newly selected character's
  // sprite sheets are preloaded (switching mascots in Settings used to show
  // a blank/late face because the sheets fetched lazily on render).
  const [applied, setApplied] = useState({
    key: character,
    directions: targetDirections,
    reactions: targetReactions,
  });
  useEffect(() => {
    const settle = () => {
      if (applied.key === character) return;
      setApplied({
        key: character,
        directions: targetDirections,
        reactions: targetReactions,
      });
    };
    if (
      applied.directions === targetDirections &&
      applied.reactions === targetReactions
    ) {
      // Sources already loaded; just sync the character key so the
      // mascot remounts (key={character}) without a network round-trip.
      Promise.resolve().then(settle);
      return;
    }
    let cancelled = false;
    const preload = (src: string) =>
      new Promise<void>((resolve) => {
        if (src.startsWith("data:")) {
          resolve();
          return;
        }
        const img = new Image();
        img.onload = () => resolve();
        img.onerror = () => resolve(); // apply anyway so a broken sheet doesn't freeze the face
        img.src = src;
      });
    Promise.all([
      preload(targetDirections),
      preload(targetReactions),
    ]).then(() => {
      if (!cancelled) settle();
    });
    return () => {
      cancelled = true;
    };
  }, [character, targetDirections, targetReactions, applied]);
  const directions = applied.directions;
  const reactions = applied.reactions;
  // Round chat face fills+centers via these per-frame anchors. Presets and
  // generated sheets resolve instantly; custom PNGs measure on first render.
  const faceFloors = useMascotFloor(
    directions,
    reactions,
    character !== "custom",
  );

  // Auto-scroll
  useEffect(() => {
    bodyRef.current?.scrollTo({
      top: bodyRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  // Focus input when panel opens
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Escape closes
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setFullscreen(false);
        setOpen(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Periodic speech-bubble tips. The bubble only renders while the panel is
  // closed and a tip is active, so opening the panel simply hides it — no
  // state reset needed here. Timers are cleared on cleanup.
  useEffect(() => {
    if (open) return;
    let showTimer: number;
    let hideTimer: number;
    let idx = Math.floor(Math.random() * chatTips.length);
    let active = true;

    const schedule = () => {
      const delay = TIP_INTERVAL + Math.random() * 10_000;
      showTimer = window.setTimeout(() => {
        if (!active) return;
        setTip(tr(chatTips[idx % chatTips.length]));
        setTipVisible(true);
        idx++;
        hideTimer = window.setTimeout(() => {
          setTipVisible(false);
          schedule();
        }, TIP_DURATION);
      }, delay);
    };
    schedule();
    return () => {
      active = false;
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
    };
  }, [open]);

  function submit(text: string) {
    const q = text.trim();
    if (!q) return;
    const answer = assistant.answer(q);
    idRef.current += 1;
    const id = String(idRef.current);
    setMessages((prev) => [
      ...prev,
      { id: `${id}-q`, role: "user", text: q },
      {
        id: `${id}-a`,
        role: "assistant",
        text: answer.text,
        link: answer.link,
      },
    ]);
    setDraft("");
  }

  // Seed welcome
  const renderedMessages: Message[] =
    open && messages.length === 0
      ? [{ id: "welcome", role: "system", text: assistant.welcome() }]
      : messages;

  /** Renders the mascot face — uses MascotPage for presets (animated), img for custom/generated. */
  const renderMascot = useCallback(
    (size: number) => {
      if (character === "custom" && customImage) {
        return (
          <img
            src={customImage}
            alt={tr("Custom mascot")}
            width={size}
            height={size}
            style={{ borderRadius: "50%", objectFit: "cover" }}
            className="chat-mascot-custom"
          />
        );
      }
      return (
        <MascotPage
          key={character}
          directions={directions}
          reactions={reactions}
          size={size}
          label={tr("mascot")}
          disableSquash
          // Round chat face: size the body to the face diameter and center it
          // (ears/hats may run past the circular clip on purpose).
          centered
          floors={faceFloors}
        />
      );
    },
    [character, customImage, directions, reactions, faceFloors],
  );

  return (
    <>
      {open ? (
        <div
          className="chat-backdrop"
          onClick={() => {
            setFullscreen(false);
            setOpen(false);
          }}
          aria-hidden="true"
        />
      ) : null}

      {/* Periodic speech bubble tip (hidden while panel is open) */}
      {!open && tip !== null ? (
        <div
          className={`chat-tip-bubble${tipVisible ? " visible" : ""}`}
          role="status"
          aria-live="polite"
        >
          {tip}
        </div>
      ) : null}

      {open ? (
        <section
          className={`chat-panel${fullscreen ? " fullscreen" : ""}`}
          aria-label={tr("NoteTatCa assistant")}
        >
          <header className="chat-panel-header">
            <div className="chat-panel-brand">
              <div className="chat-panel-mascot">{renderMascot(isMobile ? 44 : 64)}</div>
              <div className="chat-panel-brand-text">
                <strong>{tr("NoteTatCa assistant")}</strong>
                <small>{tr("How can I help?")}</small>
              </div>
            </div>
            <div className="chat-panel-actions">
              <button
                type="button"
                className="chat-panel-action"
                onClick={() => setFullscreen((v) => !v)}
                aria-label={tr(fullscreen ? "Exit fullscreen" : "Fullscreen")}
              >
                {fullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
              </button>
              <button
                type="button"
                className="chat-panel-close"
                onClick={() => {
                  setFullscreen(false);
                  setOpen(false);
                }}
                aria-label={tr("Close")}
              >
                <X size={16} />
              </button>
            </div>
          </header>

          <div
            className="chat-panel-body"
            ref={bodyRef}
            role="log"
            aria-live="polite"
          >
            {renderedMessages.map((m) =>
              m.role === "system" ? (
                <div key={m.id} className="chat-row chat-row-system">
                  {m.text}
                </div>
              ) : m.role === "user" ? (
                <div key={m.id} className="chat-row chat-row-user">
                  {m.text}
                </div>
              ) : (
                <div key={m.id} className="chat-row chat-row-assistant">
                  <div className="chat-bubble">
                    {m.text}
                    {m.link ? (
                      <a
                        className="chat-bubble-link"
                        href={m.link.to}
                        onClick={() => setOpen(false)}
                      >
                        {m.link.label}
                      </a>
                    ) : null}
                  </div>
                </div>
              ),
            )}
          </div>

          <div className="chat-panel-suggestions">
            {assistant.quickPrompts.map((p, i) => (
              <button
                key={i}
                type="button"
                className="chat-suggestion"
                onClick={() => submit(p.q)}
              >
                {p.label}
              </button>
            ))}
          </div>

          <form
            className="chat-panel-input"
            onSubmit={(e) => {
              e.preventDefault();
              submit(draft);
            }}
          >
            <input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={tr("Ask about NoteTatCa…")}
              aria-label={tr("Ask about NoteTatCa…")}
              maxLength={300}
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              aria-label={tr("Send")}
              className="chat-send"
            >
              <Send size={16} />
            </button>
          </form>
        </section>
      ) : null}

      {/* FAB with animated mascot. On mobile the panel is a bottom sheet, so
          the round FAB would float over it — hide the FAB while the panel is
          open (desktop keeps it, dimmed, as the toggle). */}
      {!isMobile || !open ? (
        <button
          type="button"
          className="chat-fab"
          aria-label={tr("Open NoteTatCa assistant")}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <span className="chat-fab-face">{renderMascot(isMobile ? 64 : 126)}</span>
        </button>
      ) : null}
    </>
  );
}
