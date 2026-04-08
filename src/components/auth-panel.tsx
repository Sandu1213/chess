"use client";

import { useState } from "react";
import { useLocale } from "@/components/locale-provider";

type AuthMode = "register" | "login";

type AuthPanelProps = {
  mode: AuthMode;
  pending: boolean;
  onModeChange: (mode: AuthMode) => void;
  onAuthenticate: (mode: AuthMode, nickname: string, password: string) => Promise<void>;
  onInteraction?: () => void;
};

export function AuthPanel({
  mode,
  pending,
  onModeChange,
  onAuthenticate,
  onInteraction,
}: AuthPanelProps) {
  const { locale } = useLocale();
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");

  const text =
    locale === "zh"
      ? {
          login: "\u767b\u5f55",
          register: "\u6ce8\u518c",
          nickname: "\u6635\u79f0",
          nicknamePlaceholder: "\u4f8b\u5982 KnightDuke",
          password: "\u5bc6\u7801",
          passwordPlaceholder: "6-32 \u4f4d\u5b57\u7b26",
          submitLogin: "\u7acb\u5373\u767b\u5f55",
          submitRegister: "\u521b\u5efa\u8d26\u53f7",
          working: "\u5904\u7406\u4e2d...",
          footer: "\u767b\u5f55\u540e\u7684\u6709\u6548\u80dc\u5c40\u4f1a\u8ba1\u5165 10 \u5206\u699c\u5355\u89e3\u9501\u3002",
        }
      : {
          login: "Sign in",
          register: "Register",
          nickname: "Nickname",
          nicknamePlaceholder: "For example KnightDuke",
          password: "Password",
          passwordPlaceholder: "6-32 characters",
          submitLogin: "Sign in now",
          submitRegister: "Create account",
          working: "Working...",
          footer: "Signed-in verified wins count toward the 10-point leaderboard unlock.",
        };

  return (
    <div className="space-y-6">
      <div className="inline-flex rounded-full border border-white/10 bg-slate-950/40 p-1">
        {(["login", "register"] as const).map((value) => {
          const active = value === mode;

          return (
            <button
              key={value}
              type="button"
              onClick={() => {
                onInteraction?.();
                onModeChange(value);
              }}
              className={[
                "rounded-full px-4 py-2 text-sm font-semibold transition",
                active
                  ? "bg-gradient-to-r from-sky-500 to-indigo-500 text-white"
                  : "text-slate-300 hover:text-white",
              ].join(" ")}
            >
              {value === "login" ? text.login : text.register}
            </button>
          );
        })}
      </div>

      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onInteraction?.();
          void onAuthenticate(mode, nickname, password);
        }}
      >
        <label className="block space-y-2 text-sm text-slate-200">
          <span>{text.nickname}</span>
          <input
            value={nickname}
            onChange={(event) => {
              onInteraction?.();
              setNickname(event.target.value);
            }}
            placeholder={text.nicknamePlaceholder}
            maxLength={20}
            required
            className="h-12 w-full rounded-2xl border border-white/10 bg-slate-950/40 px-4 text-white outline-none transition placeholder:text-slate-500 focus:border-sky-400/70"
          />
        </label>

        <label className="block space-y-2 text-sm text-slate-200">
          <span>{text.password}</span>
          <input
            type="password"
            value={password}
            onChange={(event) => {
              onInteraction?.();
              setPassword(event.target.value);
            }}
            placeholder={text.passwordPlaceholder}
            minLength={6}
            maxLength={32}
            required
            className="h-12 w-full rounded-2xl border border-white/10 bg-slate-950/40 px-4 text-white outline-none transition placeholder:text-slate-500 focus:border-sky-400/70"
          />
        </label>

        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-12 w-full items-center justify-center rounded-2xl bg-gradient-to-r from-sky-500 via-cyan-400 to-indigo-500 text-sm font-semibold text-white shadow-[0_12px_36px_rgba(56,189,248,0.35)] transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-65"
        >
          {pending ? text.working : mode === "login" ? text.submitLogin : text.submitRegister}
        </button>
      </form>

      <p className="text-sm leading-6 text-slate-300">{text.footer}</p>
    </div>
  );
}
