"use client";

import { useState } from "react";

type AuthMode = "register" | "login";

type AuthPanelProps = {
  mode: AuthMode;
  pending: boolean;
  onModeChange: (mode: AuthMode) => void;
  onAuthenticate: (mode: AuthMode, nickname: string, password: string) => Promise<void>;
};

export function AuthPanel({
  mode,
  pending,
  onModeChange,
  onAuthenticate,
}: AuthPanelProps) {
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");

  return (
    <div className="space-y-6">
      <div className="inline-flex rounded-full border border-white/10 bg-slate-950/40 p-1">
        {(["login", "register"] as const).map((value) => {
          const active = value === mode;

          return (
            <button
              key={value}
              type="button"
              onClick={() => onModeChange(value)}
              className={[
                "rounded-full px-4 py-2 text-sm font-semibold transition",
                active
                  ? "bg-gradient-to-r from-sky-500 to-indigo-500 text-white"
                  : "text-slate-300 hover:text-white",
              ].join(" ")}
            >
              {value === "login" ? "登录" : "注册"}
            </button>
          );
        })}
      </div>

      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void onAuthenticate(mode, nickname, password);
        }}
      >
        <label className="block space-y-2 text-sm text-slate-200">
          <span>昵称</span>
          <input
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            placeholder="例如 KnightDuke"
            maxLength={20}
            required
            className="h-12 w-full rounded-2xl border border-white/10 bg-slate-950/40 px-4 text-white outline-none transition placeholder:text-slate-500 focus:border-sky-400/70"
          />
        </label>

        <label className="block space-y-2 text-sm text-slate-200">
          <span>密码</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="6-32 位密码"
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
          {pending ? "处理中..." : mode === "login" ? "立即登录" : "立即注册"}
        </button>
      </form>

      <p className="text-sm leading-6 text-slate-300">
        登录后可累计胜场积分，达到 10 分后即可进入排行榜页面。
      </p>
    </div>
  );
}
