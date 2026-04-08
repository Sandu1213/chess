"use client";

import { useLocale } from "@/components/locale-provider";

type ResultTone = "success" | "error" | "draw";

type PvpResultModalProps = {
  open: boolean;
  tone: ResultTone;
  title: string;
  message: string;
  detail: string;
  roomId: string | null;
  pending?: boolean;
  onClose: () => void;
  onPrimaryAction: () => void;
};

function glyphForTone(tone: ResultTone) {
  if (tone === "success") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 13.5 9.2 17.5 19 7.5" />
      </svg>
    );
  }

  if (tone === "error") {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 7 17 17M17 7 7 17" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 12h12" />
      <path d="M8 7a5 5 0 0 1 8 0" />
      <path d="M8 17a5 5 0 0 0 8 0" />
    </svg>
  );
}

export function PvpResultModal({
  open,
  tone,
  title,
  message,
  detail,
  roomId,
  pending = false,
  onClose,
  onPrimaryAction,
}: PvpResultModalProps) {
  const { locale } = useLocale();

  if (!open) {
    return null;
  }

  const text =
    locale === "zh"
      ? {
          badge: "\u771f\u4eba\u5bf9\u6218",
          close: "\u5173\u95ed\u7ed3\u679c\u5f39\u7a97",
          roomEnded: (id: string) => `\u623f\u95f4 ${id} \u5df2\u7ed3\u675f\u3002`,
          primary: "\u8fd4\u56de\u5927\u5385",
          working: "\u5904\u7406\u4e2d...",
        }
      : {
          badge: "Live PvP",
          close: "Close result dialog",
          roomEnded: (id: string) => `Room ${id} has ended.`,
          primary: "Back to lobby",
          working: "Working...",
        };

  return (
    <div className="modal-backdrop result-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 p-4 backdrop-blur-md">
      <div className="modal-hit absolute inset-0" aria-hidden="true" onClick={onClose} />
      <div className={["result-modal", tone].join(" ")}>
        <div className="result-orbit" aria-hidden="true" />
        <div className="modal-top">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">{text.badge}</p>
            <h2 className="modal-title text-3xl font-semibold text-white">{title}</h2>
            <p className="text-sm leading-6 text-slate-300">{message}</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label={text.close}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6 18 18M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div className="result-body">
          <div className="result-badge">{glyphForTone(tone)}</div>
          <div className="result-copy">
            <p className="result-detail">{detail}</p>
            {roomId ? <p className="text-sm text-slate-400">{text.roomEnded(roomId)}</p> : null}
          </div>
        </div>
        <div className="result-actions">
          <button
            type="button"
            onClick={onPrimaryAction}
            disabled={pending}
            className="primary-button block inline-flex min-h-12 w-full items-center justify-center rounded-[1.2rem] bg-gradient-to-r from-sky-500 via-cyan-400 to-indigo-500 px-5 text-sm font-semibold text-white shadow-[0_12px_36px_rgba(56,189,248,0.28)] transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending ? text.working : text.primary}
          </button>
        </div>
      </div>
    </div>
  );
}
