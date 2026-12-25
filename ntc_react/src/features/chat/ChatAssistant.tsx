import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Send, X } from "lucide-react";
import {
  mascotPresetSources,
  useMascotPreference,
} from "../mascot/mascotPreference";
import { useAuth } from "../../shared/hooks";
import { useAccountMascot } from "../mascot/generatedMascot";
import { t as tr, useLanguage } from "../../shared/i18n";
import { useChatAssistant } from "./helpAnswers";
import "./ChatAssistant.css";

type Message = {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  link?: { to: string; label: string };
};

export function ChatAssistant() {
  useLanguage();
  const assistant = useChatAssistant();
  const { enabled, character, customImage } = useMascotPreference();
  const actor = useAuth();
  const { images: generated } = useAccountMascot(
    actor.status === "guest" ? undefined : actor.session?.userId,
    enabled && character === "generated",
  );

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const idRef = useRef(0);

  // Auto-scroll to the bottom when the message list grows.
  useEffect(() => {
    bodyRef.current?.scrollTo({
      top: bodyRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  // Focus the input when the panel opens.
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Escape closes the panel.
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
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

  // Determine the static face to show in the FAB.
  // Preset mascots: center frame of the 3x3 directions sheet.
  // Custom / generated: full image.
  const preset =
    character === "custom" || character === "generated" ? "bunny" : character;
  const sources = mascotPresetSources(
    preset as Parameters<typeof mascotPresetSources>[0],
  );
  const faceSrc =
    character === "custom" && customImage
      ? customImage
      : character === "generated" && generated
        ? generated.directions
        : sources.directions;
  const isStaticImage = character === "custom" || (character === "generated" && !!generated);

  const faceStyle: CSSProperties = isStaticImage
    ? {
        backgroundImage: `url(${faceSrc})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }
    : {
        backgroundImage: `url(${faceSrc})`,
        backgroundSize: "300% 300%",
        backgroundPosition: "50% 50%",
        backgroundRepeat: "no-repeat",
      };

  // Seed a welcome line the first time the panel renders, without a state
  // update (avoids a cascading render in an effect).
  const renderedMessages: Message[] =
    open && messages.length === 0
      ? [{ id: "welcome", role: "system", text: assistant.welcome() }]
      : messages;

  return (
    <>
      {open ? (
        <div
          className="chat-backdrop"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      ) : null}
      {open ? (
        <section className="chat-panel" aria-label={tr("NoteTatCa assistant")}>
          <header className="chat-panel-header">
            <div className="chat-panel-brand">
              <span className="chat-panel-avatar" style={faceStyle} />
              <strong>{tr("NoteTatCa assistant")}</strong>
            </div>
            <button
              type="button"
              className="chat-panel-close"
              onClick={() => setOpen(false)}
              aria-label={tr("Close")}
            >
              <X size={16} />
            </button>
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
      <button
        type="button"
        className="chat-fab"
        style={faceStyle}
        aria-label={tr("Open NoteTatCa assistant")}
        aria-expanded={open}
        aria-controls="chat-panel"
        onClick={() => setOpen((v) => !v)}
      />
    </>
  );
}
