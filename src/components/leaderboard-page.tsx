"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LeaderboardPanel } from "@/components/leaderboard-panel";
import { useLocale } from "@/components/locale-provider";
import { SiteHeader } from "@/components/site-header";
import type { LeaderboardEntry, PublicUser } from "@/lib/store";

type LeaderboardPageProps = {
  initialEntries: LeaderboardEntry[];
  user: PublicUser;
};

export function LeaderboardPage({ initialEntries, user }: LeaderboardPageProps) {
  const router = useRouter();
  const { locale } = useLocale();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const text =
    locale === "zh"
      ? {
          logoutFailed: "\u9000\u51fa\u5931\u8d25\u3002",
          badge: "\u6392\u884c\u699c",
          title: "Top 30 \u6392\u884c",
          description: "\u53ea\u6709\u5df2\u767b\u5f55\u7528\u6237\u624d\u80fd\u67e5\u770b\u699c\u5355\u3002IP \u5730\u5740\u5df2\u505a\u63a9\u7801\u5904\u7406\uff0c\u4ec5\u5c55\u793a\u79ef\u5206\u8fbe\u5230 10 \u5206\u7684\u8d26\u53f7\u3002",
        }
      : {
          logoutFailed: "Sign-out failed.",
          badge: "Leaderboard",
          title: "Top 30 Standings",
          description:
            "Only signed-in users can open the leaderboard. IP addresses are masked and only accounts with 10 or more points are listed.",
        };

  async function handleLogout() {
    setPending(true);
    setMessage(null);

    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      const payload = (await response.json()) as { message?: string };

      if (!response.ok) {
        throw new Error(payload.message || text.logoutFailed);
      }

      router.replace("/");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : text.logoutFailed);
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[1500px] flex-col px-4 py-5 sm:px-6 lg:px-8">
      <SiteHeader
        activePage="leaderboard"
        user={user}
        pendingAction={pending}
        onLogout={() => {
          void handleLogout();
        }}
      />

      <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-slate-950/55 px-6 py-8 shadow-[0_30px_120px_rgba(15,23,42,0.45)] backdrop-blur-2xl sm:px-8 lg:px-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(56,189,248,0.16),transparent_32%),radial-gradient(circle_at_bottom_right,rgba(99,102,241,0.18),transparent_28%)]" />

        <div className="relative space-y-8">
          <div className="space-y-4 rounded-[1.75rem] border border-white/10 bg-white/6 p-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/20 bg-sky-400/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.25em] text-sky-100">
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_18px_rgba(74,222,128,0.75)]" />
              {text.badge}
            </div>
            <div className="space-y-3">
              <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">{text.title}</h1>
              <p className="max-w-3xl text-sm leading-6 text-slate-300 sm:text-base">{text.description}</p>
            </div>
            {message ? (
              <div className="rounded-[1.4rem] border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-100">
                {message}
              </div>
            ) : null}
          </div>

          <LeaderboardPanel currentUserId={user.id} entries={initialEntries} showHeader={false} />
        </div>
      </section>
    </main>
  );
}
