"use client";

import Link from "next/link";
import { useLocale } from "@/components/locale-provider";
import type { PublicUser } from "@/lib/store";

type HeaderPage = "practice" | "versus" | "leaderboard";

type SiteHeaderProps = {
  activePage: HeaderPage;
  user: PublicUser | null;
  pendingAction?: boolean;
  onAuthClick?: () => void;
  onLogout?: () => void;
  onVersusClick?: () => void;
  onLeaderboardClick?: () => void;
};

const inactiveNavClasses =
  "inline-flex h-11 items-center rounded-full border border-white/12 bg-white/6 px-5 text-sm font-semibold text-slate-100 transition hover:border-white/20 hover:bg-white/10";
const activeNavClasses =
  "inline-flex h-11 items-center rounded-full border border-sky-400/25 bg-sky-400/12 px-5 text-sm font-semibold text-sky-100";

function NavItem({
  active,
  href,
  label,
  onClick,
}: {
  active: boolean;
  href: string;
  label: string;
  onClick?: () => void;
}) {
  if (active) {
    return <span className={activeNavClasses}>{label}</span>;
  }

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={inactiveNavClasses}>
        {label}
      </button>
    );
  }

  return (
    <Link href={href} className={inactiveNavClasses}>
      {label}
    </Link>
  );
}

export function SiteHeader({
  activePage,
  user,
  pendingAction = false,
  onAuthClick,
  onLogout,
  onVersusClick,
  onLeaderboardClick,
}: SiteHeaderProps) {
  const { locale, setLocale } = useLocale();
  const text =
    locale === "zh"
      ? {
          practice: "\u966a\u7ec3\u6a21\u5f0f",
          versus: "\u771f\u4eba\u5bf9\u6218",
          leaderboard: "\u6392\u884c\u699c",
          score: (score: number, ip: string) => `\u79ef\u5206 ${score} \u00b7 \u6700\u8fd1 IP ${ip}`,
          auth: "\u767b\u5f55 / \u6ce8\u518c",
          logout: "\u9000\u51fa\u767b\u5f55",
          working: "\u5904\u7406\u4e2d...",
          languageLabel: "\u8bed\u8a00",
        }
      : {
          practice: "Practice",
          versus: "Versus",
          leaderboard: "Leaderboard",
          score: (score: number, ip: string) => `Score ${score} \u00b7 Recent IP ${ip}`,
          auth: "Sign in / Register",
          logout: "Sign out",
          working: "Working...",
          languageLabel: "Language",
        };

  return (
    <header className="mb-6 flex flex-col gap-4 rounded-[1.75rem] border border-white/10 bg-slate-950/60 px-5 py-4 shadow-[0_24px_80px_rgba(15,23,42,0.32)] backdrop-blur-2xl lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
        <Link href="/" className="flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-400 via-cyan-300 to-indigo-500 text-lg font-black text-slate-950">
            K
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.26em] text-sky-200/70">
              Knightline
            </p>
            <p className="mt-1 text-lg font-semibold text-white">Chess Arena</p>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-2">
          <NavItem active={activePage === "practice"} href="/" label={text.practice} />
          <NavItem
            active={activePage === "versus"}
            href="/versus"
            label={text.versus}
            onClick={activePage === "versus" ? undefined : onVersusClick}
          />
          <NavItem
            active={activePage === "leaderboard"}
            href="/leaderboard"
            label={text.leaderboard}
            onClick={activePage === "leaderboard" ? undefined : onLeaderboardClick}
          />
        </nav>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-3">
        <div
          className="inline-flex items-center rounded-full border border-white/12 bg-white/6 p-1"
          aria-label={text.languageLabel}
        >
          <button
            type="button"
            onClick={() => setLocale("zh")}
            className={[
              "rounded-full px-3 py-2 text-xs font-semibold transition",
              locale === "zh" ? "bg-sky-400/16 text-sky-100" : "text-slate-300 hover:text-white",
            ].join(" ")}
          >
            {"\u4e2d"}
          </button>
          <button
            type="button"
            onClick={() => setLocale("en")}
            className={[
              "rounded-full px-3 py-2 text-xs font-semibold transition",
              locale === "en" ? "bg-sky-400/16 text-sky-100" : "text-slate-300 hover:text-white",
            ].join(" ")}
          >
            EN
          </button>
        </div>

        {user ? (
          <>
            <div className="rounded-full border border-white/12 bg-white/6 px-5 py-3 text-right">
              <p className="text-sm font-semibold text-white">{user.nickname}</p>
              <p className="text-xs text-slate-300">{text.score(user.score, user.lastIp)}</p>
            </div>
            {onLogout ? (
              <button
                type="button"
                onClick={onLogout}
                disabled={pendingAction}
                className="inline-flex h-11 items-center rounded-full border border-white/12 px-5 text-sm font-semibold text-slate-100 transition hover:border-white/20 hover:bg-white/8 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pendingAction ? text.working : text.logout}
              </button>
            ) : null}
          </>
        ) : onAuthClick ? (
          <button
            type="button"
            onClick={onAuthClick}
            className="inline-flex h-11 items-center rounded-full bg-gradient-to-r from-sky-500 via-cyan-400 to-indigo-500 px-5 text-sm font-semibold text-white shadow-[0_12px_36px_rgba(56,189,248,0.28)] transition hover:scale-[1.01]"
          >
            {text.auth}
          </button>
        ) : null}
      </div>
    </header>
  );
}
