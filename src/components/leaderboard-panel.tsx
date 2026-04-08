"use client";

import { useLocale } from "@/components/locale-provider";
import type { LeaderboardEntry } from "@/lib/store";

type LeaderboardPanelProps = {
  currentUserId?: string | null;
  entries: LeaderboardEntry[];
  showHeader?: boolean;
};

export function LeaderboardPanel({
  currentUserId,
  entries,
  showHeader = true,
}: LeaderboardPanelProps) {
  const { locale } = useLocale();
  const text =
    locale === "zh"
      ? {
          kicker: "\u6392\u884c\u699c",
          title: "Top 30 \u6392\u884c",
          helper: "\u53ea\u5c55\u793a\u79ef\u5206\u8fbe\u5230 10 \u5206\u7684\u8d26\u53f7",
          empty: "\u8fd8\u6ca1\u6709\u8d26\u53f7\u8fbe\u5230 10 \u5206\uff0c\u4f60\u53ef\u4ee5\u6210\u4e3a\u7b2c\u4e00\u4e2a\u4e0a\u699c\u7684\u73a9\u5bb6\u3002",
          rank: "\u6392\u540d",
          nickname: "\u6635\u79f0",
          ip: "IP \u5730\u5740",
          score: "\u79ef\u5206",
        }
      : {
          kicker: "Leaderboard",
          title: "Top 30 Standings",
          helper: "Only accounts with 10 or more points are shown",
          empty: "No account has reached 10 points yet. Be the first to enter the board.",
          rank: "Rank",
          nickname: "Nickname",
          ip: "IP Address",
          score: "Score",
        };

  return (
    <section className="rounded-[1.75rem] border border-white/10 bg-white/6 p-6 shadow-[0_24px_60px_rgba(15,23,42,0.35)] backdrop-blur-xl">
      {showHeader ? (
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-sky-200/70">{text.kicker}</p>
            <h2 className="mt-3 text-2xl font-semibold text-white">{text.title}</h2>
          </div>
          <p className="text-right text-sm text-slate-300">{text.helper}</p>
        </div>
      ) : null}

      {entries.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-dashed border-white/10 bg-slate-950/30 px-5 py-10 text-center text-sm text-slate-400">
          {text.empty}
        </div>
      ) : (
        <div className="mt-6 overflow-hidden rounded-3xl border border-white/10">
          <div className="overflow-x-auto">
            <div className="min-w-[640px]">
              <div className="grid grid-cols-[84px_minmax(0,1.4fr)_minmax(0,1fr)_88px] bg-white/8 px-4 py-3 text-xs font-semibold uppercase tracking-[0.2em] text-slate-300">
                <span>{text.rank}</span>
                <span>{text.nickname}</span>
                <span>{text.ip}</span>
                <span className="text-right">{text.score}</span>
              </div>
              <div className="divide-y divide-white/8">
                {entries.map((entry, index) => {
                  const isCurrentUser = entry.id === currentUserId;

                  return (
                    <div
                      key={entry.id}
                      className={[
                        "grid grid-cols-[84px_minmax(0,1.4fr)_minmax(0,1fr)_88px] items-center px-4 py-3 text-sm transition",
                        isCurrentUser ? "bg-sky-400/10" : "bg-transparent hover:bg-white/5",
                      ].join(" ")}
                    >
                      <span className="font-semibold text-slate-100">#{index + 1}</span>
                      <span className="truncate text-white">{entry.nickname}</span>
                      <span className="truncate text-slate-300">{entry.ip}</span>
                      <span className="text-right font-semibold text-emerald-300">{entry.score}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
