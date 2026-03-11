"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LeaderboardPanel } from "@/components/leaderboard-panel";
import type { LeaderboardEntry, PublicUser } from "@/lib/store";

type LeaderboardPageProps = {
  initialEntries: LeaderboardEntry[];
  user: PublicUser;
};

export function LeaderboardPage({
  initialEntries,
  user,
}: LeaderboardPageProps) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleLogout() {
    setPending(true);
    setMessage(null);

    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      const payload = (await response.json()) as { message?: string };

      if (!response.ok) {
        throw new Error(payload.message || "退出失败。");
      }

      router.replace("/");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "退出失败。");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[1500px] flex-col px-4 py-5 sm:px-6 lg:px-8">
      <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-slate-950/55 px-6 py-8 shadow-[0_30px_120px_rgba(15,23,42,0.45)] backdrop-blur-2xl sm:px-8 lg:px-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(56,189,248,0.16),transparent_32%),radial-gradient(circle_at_bottom_right,rgba(99,102,241,0.18),transparent_28%)]" />

        <div className="relative space-y-8">
          <header className="flex flex-col gap-5 rounded-[1.75rem] border border-white/10 bg-white/6 p-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-3">
              <Link
                href="/"
                className="inline-flex h-11 items-center rounded-full border border-white/12 bg-white/6 px-5 text-sm font-semibold text-slate-100 transition hover:border-white/20 hover:bg-white/10"
              >
                返回对局
              </Link>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.26em] text-sky-200/70">
                  排行榜
                </p>
                <h1 className="mt-3 text-4xl font-semibold tracking-tight text-white">
                  Top 30 对局榜
                </h1>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300 sm:text-base">
                  这里展示积分达到 10 分的账号。排行榜为独立页面，仅登录后可查看。
                </p>
              </div>
            </div>

            <div className="rounded-[1.5rem] border border-white/10 bg-slate-950/45 p-4">
              <p className="text-lg font-semibold text-white">{user.nickname}</p>
              <p className="mt-1 text-sm text-slate-300">
                当前积分 {user.score} · 最近 IP {user.lastIp}
              </p>
              <button
                type="button"
                onClick={() => void handleLogout()}
                disabled={pending}
                className="mt-4 inline-flex h-11 items-center justify-center rounded-full border border-white/12 px-5 text-sm font-semibold text-slate-100 transition hover:border-white/20 hover:bg-white/8 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pending ? "处理中..." : "退出登录"}
              </button>
              {message ? <p className="mt-3 text-sm text-rose-200">{message}</p> : null}
            </div>
          </header>

          <LeaderboardPanel currentUserId={user.id} entries={initialEntries} showHeader={false} />
        </div>
      </section>
    </main>
  );
}
