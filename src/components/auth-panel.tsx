"use client";

import { useState } from "react";
import type { PublicUser } from "@/lib/store";

type AuthMode = "register" | "login";

type AuthPanelProps = {
  mode: AuthMode;
  pending: boolean;
  user: PublicUser | null;
  onModeChange: (mode: AuthMode) => void;
  onAuthenticate: (mode: AuthMode, nickname: string, password: string) => Promise<void>;
  onLogout: () => Promise<void>;
};

export function AuthPanel({
  mode,
  pending,
  user,
  onModeChange,
  onAuthenticate,
  onLogout,
}: AuthPanelProps) {
  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");

  if (user) {
    const scoreGap = Math.max(0, 10 - user.score);
    const progress = Math.min(100, (user.score / 10) * 100);

    return (
      <section className="rounded-[1.75rem] border border-white/10 bg-white/6 p-6 shadow-[0_24px_60px_rgba(15,23,42,0.35)] backdrop-blur-xl">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-sky-200/70">
          账号中心
        </p>
        <div className="mt-4 space-y-3">
          <div>
            <p className="text-2xl font-semibold text-white">{user.nickname}</p>
            <p className="mt-1 text-sm text-slate-300">
              当前积分 {user.score} · 最近 IP {user.lastIp}
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-400/15 bg-emerald-400/8 p-4">
            <div className="flex items-center justify-between text-sm text-slate-200">
              <span>排行榜门槛</span>
              <span>{user.score}/10</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-3 text-sm text-slate-300">
              {scoreGap === 0
                ? "你已具备上榜资格，继续冲击前 30 名。"
                : `再赢 ${scoreGap} 局即可进入排行榜。`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void onLogout()}
          disabled={pending}
          className="mt-5 inline-flex h-11 items-center justify-center rounded-full border border-white/12 px-5 text-sm font-semibold text-slate-100 transition hover:border-white/20 hover:bg-white/8 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "处理中..." : "退出登录"}
        </button>
      </section>
    );
  }

  return (
    <section className="rounded-[1.75rem] border border-white/10 bg-white/6 p-6 shadow-[0_24px_60px_rgba(15,23,42,0.35)] backdrop-blur-xl">
      <p className="text-xs font-semibold uppercase tracking-[0.3em] text-sky-200/70">
        注册 / 登录
      </p>
      <h2 className="mt-3 text-2xl font-semibold text-white">固定昵称，累计积分</h2>
      <p className="mt-2 text-sm leading-6 text-slate-300">
        注册后，胜利积分会绑定到你的昵称，并在达到 10 分后参与排行榜展示。
      </p>

      <div className="mt-5 inline-flex rounded-full border border-white/10 bg-slate-950/40 p-1">
        {(["register", "login"] as const).map((value) => {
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
              {value === "register" ? "注册" : "登录"}
            </button>
          );
        })}
      </div>

      <form
        className="mt-5 space-y-4"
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
            placeholder="如：KnightDuke"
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
            placeholder="至少 6 位"
            minLength={6}
            required
            className="h-12 w-full rounded-2xl border border-white/10 bg-slate-950/40 px-4 text-white outline-none transition placeholder:text-slate-500 focus:border-sky-400/70"
          />
        </label>

        <button
          type="submit"
          disabled={pending}
          className="inline-flex h-12 w-full items-center justify-center rounded-2xl bg-gradient-to-r from-sky-500 via-cyan-400 to-indigo-500 text-sm font-semibold text-white shadow-[0_12px_36px_rgba(56,189,248,0.35)] transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-65"
        >
          {pending ? "处理中..." : mode === "register" ? "立即注册" : "立即登录"}
        </button>
      </form>
    </section>
  );
}
