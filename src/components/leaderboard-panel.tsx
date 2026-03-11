import type { LeaderboardEntry } from "@/lib/store";

type LeaderboardPanelProps = {
  currentUserId?: string | null;
  entries: LeaderboardEntry[];
};

const rankDecorations = ["🥇", "🥈", "🥉"];

export function LeaderboardPanel({
  currentUserId,
  entries,
}: LeaderboardPanelProps) {
  return (
    <section className="rounded-[1.75rem] border border-white/10 bg-white/6 p-6 shadow-[0_24px_60px_rgba(15,23,42,0.35)] backdrop-blur-xl">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-sky-200/70">
            排行榜
          </p>
          <h2 className="mt-3 text-2xl font-semibold text-white">Top 30 冠军榜</h2>
        </div>
        <p className="text-right text-sm text-slate-300">仅展示积分 ≥ 10 的用户</p>
      </div>

      {entries.length === 0 ? (
        <div className="mt-6 rounded-3xl border border-dashed border-white/10 bg-slate-950/30 px-5 py-10 text-center text-sm text-slate-400">
          还没有用户达到 10 分，成为第一个冲榜的人吧。
        </div>
      ) : (
        <div className="mt-6 overflow-hidden rounded-3xl border border-white/10">
          <div className="grid grid-cols-[72px_1fr_1fr_88px] bg-white/8 px-4 py-3 text-xs font-semibold uppercase tracking-[0.2em] text-slate-300">
            <span>排名</span>
            <span>昵称</span>
            <span>IP 地址</span>
            <span className="text-right">积分</span>
          </div>
          <div className="divide-y divide-white/8">
            {entries.map((entry, index) => {
              const isCurrentUser = entry.id === currentUserId;
              const rankLabel = rankDecorations[index] ?? `#${index + 1}`;

              return (
                <div
                  key={entry.id}
                  className={[
                    "grid grid-cols-[72px_1fr_1fr_88px] items-center px-4 py-3 text-sm transition",
                    isCurrentUser ? "bg-sky-400/10" : "bg-transparent hover:bg-white/5",
                  ].join(" ")}
                >
                  <span className="font-semibold text-slate-100">{rankLabel}</span>
                  <span className="truncate text-white">{entry.nickname}</span>
                  <span className="truncate text-slate-300">{entry.ip}</span>
                  <span className="text-right font-semibold text-emerald-300">{entry.score}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
