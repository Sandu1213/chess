"use client";

import { AuthPanel } from "@/components/auth-panel";
import { useLocale } from "@/components/locale-provider";

type AuthMode = "register" | "login";

type AuthDialogProps = {
  open: boolean;
  mode: AuthMode;
  pending: boolean;
  errorMessage?: string | null;
  onClose: () => void;
  onModeChange: (mode: AuthMode) => void;
  onAuthenticate: (mode: AuthMode, nickname: string, password: string) => Promise<void>;
  onErrorDismiss: () => void;
};

export function AuthDialog({
  open,
  mode,
  pending,
  errorMessage = null,
  onClose,
  onModeChange,
  onAuthenticate,
  onErrorDismiss,
}: AuthDialogProps) {
  const { locale } = useLocale();

  if (!open) {
    return null;
  }

  const text =
    locale === "zh"
      ? {
          badge: "\u8d26\u53f7",
          titleLogin: "\u767b\u5f55",
          titleRegister: "\u521b\u5efa\u8d26\u53f7",
          body: "\u767b\u5f55\u540e\u80dc\u5c40\u624d\u4f1a\u8ba1\u5165\u6392\u884c\u699c\uff0c\u4e5f\u80fd\u8fdb\u5165\u771f\u4eba\u5bf9\u6218\u623f\u95f4\u3002",
          close: "\u5173\u95ed\u8d26\u53f7\u5f39\u7a97",
          errorBadge: "\u9519\u8bef\u63d0\u793a",
          errorLoginTitle: "\u767b\u5f55\u5931\u8d25",
          errorRegisterTitle: "\u6ce8\u518c\u5931\u8d25",
          errorDismiss: "\u5173\u95ed\u9519\u8bef\u63d0\u793a",
        }
      : {
          badge: "Account",
          titleLogin: "Sign in",
          titleRegister: "Create account",
          body: "Signed-in wins unlock the leaderboard and let you enter live PvP rooms.",
          close: "Close auth dialog",
          errorBadge: "Error",
          errorLoginTitle: "Sign-in failed",
          errorRegisterTitle: "Registration failed",
          errorDismiss: "Dismiss auth error",
        };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/82 p-4 backdrop-blur-md">
      <div className="absolute inset-0" aria-hidden="true" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg rounded-[2rem] border border-white/10 bg-slate-950/92 p-6 shadow-[0_30px_120px_rgba(15,23,42,0.55)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">{text.badge}</p>
            <h2 className="mt-3 text-2xl font-semibold text-white">
              {mode === "login" ? text.titleLogin : text.titleRegister}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-300">{text.body}</p>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label={text.close}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6 18 18M18 6 6 18" />
            </svg>
          </button>
        </div>
        {errorMessage ? (
          <div
            className="mt-6 rounded-[1.5rem] border border-rose-400/30 bg-rose-400/10 p-4 shadow-[0_12px_36px_rgba(244,63,94,0.14)]"
            role="alert"
            aria-live="assertive"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 flex-none items-center justify-center rounded-2xl border border-rose-300/25 bg-rose-400/12 text-rose-100">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 8v5" />
                  <path d="M12 16h.01" />
                  <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.72 3h16.92a2 2 0 0 0 1.72-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-rose-200/80">{text.errorBadge}</p>
                <p className="mt-1 text-base font-semibold text-rose-100">
                  {mode === "login" ? text.errorLoginTitle : text.errorRegisterTitle}
                </p>
                <p className="mt-2 text-sm leading-6 text-rose-50/90">{errorMessage}</p>
              </div>
              <button type="button" className="icon-button" onClick={onErrorDismiss} aria-label={text.errorDismiss}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 6 18 18M18 6 6 18" />
                </svg>
              </button>
            </div>
          </div>
        ) : null}
        <div className="mt-6">
          <AuthPanel
            mode={mode}
            pending={pending}
            onModeChange={onModeChange}
            onAuthenticate={onAuthenticate}
            onInteraction={onErrorDismiss}
          />
        </div>
      </div>
    </div>
  );
}
