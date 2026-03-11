"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Chess, type Square } from "chess.js";
import { useEffect, useRef, useState } from "react";
import { AuthPanel } from "@/components/auth-panel";
import { Chessboard } from "@/components/chessboard";
import {
  chooseBotMove,
  difficultyLabels,
  type Difficulty,
} from "@/lib/chess-bot";
import type { PublicUser } from "@/lib/store";

type AuthMode = "register" | "login";

type MovePair = {
  turn: number;
  white: string;
  black: string;
};

type BannerState = {
  tone: "info" | "success" | "error";
  text: string;
} | null;

const startFen = new Chess().fen();

function buildMovePairs(history: string[]) {
  const pairs: MovePair[] = [];

  for (let index = 0; index < history.length; index += 2) {
    pairs.push({
      turn: index / 2 + 1,
      white: history[index],
      black: history[index + 1] ?? "",
    });
  }

  return pairs;
}

function getStatusText(game: Chess, isBotThinking: boolean) {
  if (game.isCheckmate()) {
    return game.turn() === "b" ? "将死，你拿下了这一局。" : "将死，AI 赢下了这一局。";
  }

  if (game.isStalemate()) {
    return "和棋，无子可动。";
  }

  if (game.isDraw()) {
    return "和棋，当前局面满足和棋条件。";
  }

  if (isBotThinking) {
    return game.isCheck() ? "你已将军，AI 正在寻找应对手段。" : "AI 正在思考下一步。";
  }

  return game.isCheck() ? "轮到你落子，当前正在被将军。" : "轮到你落子，白方先行。";
}

function getBannerClasses(tone: NonNullable<BannerState>["tone"]) {
  if (tone === "success") {
    return "border-emerald-400/20 bg-emerald-400/10 text-emerald-200";
  }

  if (tone === "error") {
    return "border-rose-400/20 bg-rose-400/10 text-rose-200";
  }

  return "border-sky-400/20 bg-sky-400/10 text-sky-100";
}

function normalizeRedirectPath(path: string | null) {
  if (!path || !path.startsWith("/") || path.startsWith("//")) {
    return null;
  }

  return path;
}

type ChessArenaProps = {
  initialUser: PublicUser | null;
};

export function ChessArena({ initialUser }: ChessArenaProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const gameRef = useRef(new Chess());
  const snapshotsRef = useRef<string[]>([startFen]);
  const timerRef = useRef<number | null>(null);
  const winReportedRef = useRef(false);

  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [user, setUser] = useState<PublicUser | null>(initialUser);
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [authPending, setAuthPending] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [postAuthRedirect, setPostAuthRedirect] = useState<string | null>(null);
  const [scorePending, setScorePending] = useState(false);
  const [isBotThinking, setIsBotThinking] = useState(false);
  const [isImmersiveMode, setIsImmersiveMode] = useState(false);
  const [fen, setFen] = useState(startFen);
  const [movePairs, setMovePairs] = useState<MovePair[]>([]);
  const [snapshots, setSnapshots] = useState<string[]>([startFen]);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [legalTargets, setLegalTargets] = useState<string[]>([]);
  const [statusText, setStatusText] = useState("轮到你落子，白方先行。");
  const [banner, setBanner] = useState<BannerState>({
    tone: "info",
    text: "点击白方棋子开始对局，支持悔棋、重开、全屏与账号积分。",
  });

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const auth = searchParams.get("auth");

    if (auth !== "login" && auth !== "register") {
      return;
    }

    setAuthMode(auth);
    setIsAuthModalOpen(true);
    setPostAuthRedirect(normalizeRedirectPath(searchParams.get("redirect")));

    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete("auth");
    nextParams.delete("redirect");

    const nextQuery = nextParams.toString();
    router.replace(nextQuery ? `/?${nextQuery}` : "/", { scroll: false });
  }, [router, searchParams]);

  useEffect(() => {
    if (!isAuthModalOpen && !isImmersiveMode) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isAuthModalOpen, isImmersiveMode]);

  useEffect(() => {
    function handleKeydown(event: KeyboardEvent) {
      if (event.key !== "Escape") {
        return;
      }

      if (isAuthModalOpen) {
        setIsAuthModalOpen(false);
        setPostAuthRedirect(null);
        return;
      }

      if (isImmersiveMode) {
        setIsImmersiveMode(false);
      }
    }

    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, [isAuthModalOpen, isImmersiveMode]);

  function openAuthModal(mode: AuthMode, redirectPath?: string) {
    setAuthMode(mode);
    setIsAuthModalOpen(true);
    setPostAuthRedirect(normalizeRedirectPath(redirectPath ?? null));
  }

  function closeAuthModal() {
    setIsAuthModalOpen(false);
    setPostAuthRedirect(null);
  }

  function clearTimer() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }

  function syncGameState(nextThinking = false) {
    const game = gameRef.current;
    setFen(game.fen());
    setMovePairs(buildMovePairs(game.history()));
    setStatusText(getStatusText(game, nextThinking));
    setSelectedSquare(null);
    setLegalTargets([]);
  }

  function pushSnapshot() {
    const nextSnapshots = [...snapshotsRef.current, gameRef.current.fen()];
    snapshotsRef.current = nextSnapshots;
    setSnapshots(nextSnapshots);
  }

  async function handleGameOver() {
    const game = gameRef.current;
    const playerWon = game.isCheckmate() && game.turn() === "b";

    if (playerWon) {
      if (!user) {
        setBanner({
          tone: "success",
          text: "你赢了。登录或注册后即可累计积分，并在达到 10 分后查看排行榜。",
        });
        return;
      }

      if (winReportedRef.current) {
        return;
      }

      winReportedRef.current = true;
      setScorePending(true);

      try {
        const response = await fetch("/api/game/win", {
          method: "POST",
        });
        const payload = (await response.json()) as {
          message?: string;
          user?: PublicUser;
        };

        if (!response.ok || !payload.user) {
          throw new Error(payload.message || "积分记录失败。");
        }

        setUser(payload.user);

        const gap = Math.max(0, 10 - payload.user.score);
        setBanner({
          tone: "success",
          text:
            gap === 0
              ? "胜利，积分 +1。你已解锁排行榜，可从顶部菜单查看。"
              : `胜利，积分 +1。再赢 ${gap} 局即可进入排行榜。`,
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "积分记录失败。";
        setBanner({
          tone: "error",
          text: `你赢了，但积分写入失败：${message}`,
        });
      } finally {
        setScorePending(false);
      }

      return;
    }

    if (game.isCheckmate()) {
      setBanner({
        tone: "error",
        text: "本局结束，AI 获胜。试试悔棋、切换难度，或直接重开一局。",
      });
      return;
    }

    setBanner({
      tone: "info",
      text: "本局和棋。你可以悔棋继续，也可以直接重开新局。",
    });
  }

  function scheduleBotMove() {
    clearTimer();
    setIsBotThinking(true);
    setStatusText(getStatusText(gameRef.current, true));

    timerRef.current = window.setTimeout(async () => {
      const game = gameRef.current;

      if (game.turn() !== "b" || game.isGameOver()) {
        setIsBotThinking(false);
        syncGameState(false);
        return;
      }

      const botMove = chooseBotMove(game.fen(), difficulty);

      if (!botMove) {
        setIsBotThinking(false);
        syncGameState(false);
        await handleGameOver();
        return;
      }

      game.move({
        from: botMove.from,
        to: botMove.to,
        promotion: botMove.promotion,
      });
      pushSnapshot();
      setIsBotThinking(false);
      syncGameState(false);

      if (game.isGameOver()) {
        await handleGameOver();
      }
    }, 520);
  }

  function handleSquareClick(square: string) {
    const game = gameRef.current;

    if (game.turn() !== "w" || isBotThinking) {
      return;
    }

    const clickedPiece = game.get(square as Square);

    if (!selectedSquare) {
      if (clickedPiece?.color === "w") {
        setSelectedSquare(square);
        setLegalTargets(
          game.moves({ square: square as Square, verbose: true }).map((move) => move.to),
        );
      }
      return;
    }

    if (selectedSquare === square) {
      setSelectedSquare(null);
      setLegalTargets([]);
      return;
    }

    if (clickedPiece?.color === "w") {
      setSelectedSquare(square);
      setLegalTargets(
        game.moves({ square: square as Square, verbose: true }).map((move) => move.to),
      );
      return;
    }

    const move = game.move({
      from: selectedSquare as Square,
      to: square as Square,
      promotion: "q",
    });

    if (!move) {
      return;
    }

    pushSnapshot();
    syncGameState(false);

    if (game.isGameOver()) {
      void handleGameOver();
      return;
    }

    scheduleBotMove();
  }

  function handleUndo() {
    clearTimer();
    setIsBotThinking(false);

    const game = gameRef.current;
    const historyLength = game.history().length;

    if (historyLength === 0) {
      return;
    }

    const stepsToUndo = game.turn() === "w" ? 2 : 1;
    const actualSteps = Math.min(historyLength, stepsToUndo);
    const nextSnapshotLength = Math.max(1, snapshotsRef.current.length - actualSteps);
    const nextFen = snapshotsRef.current[nextSnapshotLength - 1];

    game.load(nextFen);
    snapshotsRef.current = snapshotsRef.current.slice(0, nextSnapshotLength);
    setSnapshots(snapshotsRef.current);
    syncGameState(false);
    setBanner({
      tone: "info",
      text: "已悔棋，你可以重新组织这一波攻势。",
    });
  }

  function handleRestart() {
    clearTimer();
    setIsBotThinking(false);
    winReportedRef.current = false;
    gameRef.current = new Chess();
    snapshotsRef.current = [startFen];
    setSnapshots([startFen]);
    syncGameState(false);
    setBanner({
      tone: "info",
      text: "新对局已开始，祝你这一盘旗开得胜。",
    });
  }

  async function handleAuthenticate(mode: AuthMode, nickname: string, password: string) {
    setAuthPending(true);

    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          nickname,
          password,
        }),
      });
      const payload = (await response.json()) as {
        message?: string;
        user?: PublicUser;
      };

      if (!response.ok || !payload.user) {
        throw new Error(payload.message || "认证失败。");
      }

      const redirectPath = postAuthRedirect;
      setUser(payload.user);
      setIsAuthModalOpen(false);
      setPostAuthRedirect(null);
      setBanner({
        tone: "success",
        text:
          mode === "register"
            ? "注册成功。胜利积分将从当前账号开始累计。"
            : `欢迎回来，${payload.user.nickname}。`,
      });

      if (redirectPath) {
        router.push(redirectPath);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "认证失败。";
      setBanner({
        tone: "error",
        text: message,
      });
    } finally {
      setAuthPending(false);
    }
  }

  async function handleLogout() {
    setAuthPending(true);

    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      const payload = (await response.json()) as { message?: string };

      if (!response.ok) {
        throw new Error(payload.message || "退出失败。");
      }

      setUser(null);
      setBanner({
        tone: "info",
        text: "你已退出登录，当前仍可继续进行游客对局。",
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "退出失败。";
      setBanner({
        tone: "error",
        text: message,
      });
    } finally {
      setAuthPending(false);
    }
  }

  function handleOpenLeaderboard() {
    if (!user) {
      setBanner({
        tone: "info",
        text: "登录后即可查看排行榜。",
      });
      openAuthModal("login", "/leaderboard");
      return;
    }

    router.push("/leaderboard");
  }

  const canUndo = snapshots.length > 1 && !scorePending;
  const difficultyOptions = Object.entries(difficultyLabels) as Array<[Difficulty, string]>;
  const scoreGap = user ? Math.max(0, 10 - user.score) : null;
  const progress = user ? Math.min(100, (user.score / 10) * 100) : 0;

  return (
    <>
      <main className="mx-auto flex min-h-screen w-full max-w-[1600px] flex-col px-4 py-5 sm:px-6 lg:px-8">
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
              <span className="inline-flex h-11 items-center rounded-full border border-sky-400/25 bg-sky-400/12 px-5 text-sm font-semibold text-sky-100">
                对局大厅
              </span>
              <button
                type="button"
                onClick={handleOpenLeaderboard}
                className="inline-flex h-11 items-center rounded-full border border-white/12 bg-white/6 px-5 text-sm font-semibold text-slate-100 transition hover:border-white/20 hover:bg-white/10"
              >
                排行榜
              </button>
            </nav>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            {user ? (
              <>
                <div className="rounded-full border border-white/12 bg-white/6 px-5 py-3 text-right">
                  <p className="text-sm font-semibold text-white">{user.nickname}</p>
                  <p className="text-xs text-slate-300">
                    当前积分 {user.score} · 最近 IP {user.lastIp}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  disabled={authPending}
                  className="inline-flex h-11 items-center rounded-full border border-white/12 px-5 text-sm font-semibold text-slate-100 transition hover:border-white/20 hover:bg-white/8 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {authPending ? "处理中..." : "退出登录"}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="inline-flex h-11 items-center rounded-full bg-gradient-to-r from-sky-500 via-cyan-400 to-indigo-500 px-5 text-sm font-semibold text-white shadow-[0_12px_36px_rgba(56,189,248,0.28)] transition hover:scale-[1.01]"
              >
                登录 / 注册
              </button>
            )}
          </div>
        </header>

        <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-slate-950/55 px-6 py-8 shadow-[0_30px_120px_rgba(15,23,42,0.45)] backdrop-blur-2xl sm:px-8 lg:px-10">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(56,189,248,0.16),transparent_32%),radial-gradient(circle_at_bottom_right,rgba(99,102,241,0.18),transparent_28%)]" />

          <div className="relative space-y-8">
            <div className="space-y-6">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/20 bg-sky-400/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.25em] text-sky-100">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_18px_rgba(74,222,128,0.75)]" />
                  Online Chess Match
                </div>

                <div className="max-w-4xl space-y-4">
                  <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">
                    在线国际象棋对局大厅
                  </h1>
                  <p className="max-w-3xl text-base leading-7 text-slate-300 sm:text-lg">
                    与三档 AI 实时对弈，支持悔棋、重开、账号积分、排行榜与沉浸式全屏对局。
                    排行榜现已移入顶部菜单，并要求登录后查看。
                  </p>
                </div>

                <div className="flex flex-wrap gap-3 text-sm text-slate-200">
                  <span className="rounded-full border border-white/10 bg-white/8 px-4 py-2">
                    三档难度
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/8 px-4 py-2">
                    悔棋 / 重开
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/8 px-4 py-2">
                    登录解锁排行榜
                  </span>
                  <span className="rounded-full border border-white/10 bg-white/8 px-4 py-2">
                    全屏对局
                  </span>
                </div>
              </div>

              {user ? (
                <div className="grid gap-4 rounded-[1.75rem] border border-white/10 bg-white/6 p-5 lg:grid-cols-[minmax(0,1fr)_240px]">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">
                      账号状态
                    </p>
                    <p className="mt-2 text-2xl font-semibold text-white">
                      {user.nickname} · {user.score} 分
                    </p>
                    <p className="mt-2 text-sm leading-6 text-slate-300">
                      {scoreGap === 0
                        ? "你已解锁排行榜，点击顶部菜单即可进入新页面查看名次。"
                        : `再赢 ${scoreGap} 局即可解锁排行榜查看权限。`}
                    </p>
                  </div>

                  <div className="rounded-[1.5rem] border border-emerald-400/15 bg-emerald-400/8 p-4">
                    <div className="flex items-center justify-between text-sm text-slate-200">
                      <span>解锁进度</span>
                      <span>{user.score}/10</span>
                    </div>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <p className="mt-3 text-sm text-slate-300">最近登录 IP：{user.lastIp}</p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-4 rounded-[1.75rem] border border-white/10 bg-white/6 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">
                      账号与排行榜
                    </p>
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
                      右上角已集成登录与注册入口。登录后可累计胜场积分，达到 10 分即可查看排行榜。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openAuthModal("register")}
                    className="inline-flex h-12 items-center justify-center rounded-full bg-gradient-to-r from-sky-500 via-cyan-400 to-indigo-500 px-5 text-sm font-semibold text-white shadow-[0_12px_36px_rgba(56,189,248,0.28)] transition hover:scale-[1.01]"
                  >
                    立即登录 / 注册
                  </button>
                </div>
              )}
            </div>

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.75rem] border border-white/10 bg-white/6 p-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.26em] text-sky-200/70">
                      当前状态
                    </p>
                    <p className="mt-2 text-lg font-semibold text-white">{statusText}</p>
                  </div>
                  <div className="text-right text-sm text-slate-300">
                    <p>执棋方：你使用白棋</p>
                    <p>AI 难度：{difficultyLabels[difficulty]}</p>
                  </div>
                </div>

                {banner ? (
                  <div
                    className={[
                      "rounded-[1.5rem] border px-4 py-3 text-sm leading-6",
                      getBannerClasses(banner.tone),
                    ].join(" ")}
                  >
                    {banner.text}
                  </div>
                ) : null}

                <div className="mx-auto w-full max-w-[960px]">
                  <Chessboard
                    fen={fen}
                    selectedSquare={selectedSquare}
                    legalTargets={legalTargets}
                    disabled={isBotThinking || scorePending}
                    onSquareClick={handleSquareClick}
                  />
                </div>

                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto]">
                  <div className="rounded-[1.75rem] border border-white/10 bg-white/6 p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">
                      AI 难度
                    </p>
                    <div className="mt-3 flex flex-wrap gap-3">
                      {difficultyOptions.map(([value, label]) => {
                        const active = value === difficulty;

                        return (
                          <button
                            key={value}
                            type="button"
                            onClick={() => {
                              setDifficulty(value);
                              setBanner({
                                tone: "info",
                                text: `难度已切换为 ${label}，新的 AI 策略会立刻生效。`,
                              });
                            }}
                            className={[
                              "rounded-full px-4 py-2 text-sm font-semibold transition",
                              active
                                ? "bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-[0_10px_30px_rgba(99,102,241,0.35)]"
                                : "border border-white/10 bg-slate-950/45 text-slate-200 hover:border-white/20 hover:bg-white/8",
                            ].join(" ")}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-stretch gap-3">
                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={!canUndo || isBotThinking}
                      className="inline-flex min-h-14 items-center justify-center rounded-[1.4rem] border border-white/12 bg-white/6 px-5 text-sm font-semibold text-slate-100 transition hover:border-white/20 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      悔棋
                    </button>
                    <button
                      type="button"
                      onClick={handleRestart}
                      disabled={scorePending}
                      className="inline-flex min-h-14 items-center justify-center rounded-[1.4rem] bg-gradient-to-r from-sky-500 via-cyan-400 to-indigo-500 px-5 text-sm font-semibold text-white shadow-[0_12px_36px_rgba(56,189,248,0.3)] transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-65"
                    >
                      重开
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsImmersiveMode(true)}
                      className="inline-flex min-h-14 items-center justify-center rounded-[1.4rem] border border-cyan-400/25 bg-cyan-400/10 px-5 text-sm font-semibold text-cyan-100 transition hover:border-cyan-300/40 hover:bg-cyan-400/16"
                    >
                      全屏对局
                    </button>
                  </div>
                </div>
              </div>

              <aside className="space-y-4">
                <div className="rounded-[1.75rem] border border-white/10 bg-white/6 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">
                        对局信息
                      </p>
                      <p className="mt-2 text-2xl font-semibold text-white">{movePairs.length}</p>
                      <p className="text-sm text-slate-300">已完成回合数</p>
                    </div>
                    <div className="text-right text-sm text-slate-300">
                      <p>{isBotThinking ? "AI 思考中" : "等待你的落子"}</p>
                      <p>{user ? `当前积分 ${user.score}` : "游客对局不累计积分"}</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-[1.75rem] border border-white/10 bg-white/6 p-4">
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">
                        着法记录
                      </p>
                      <p className="mt-2 text-sm text-slate-300">
                        最近对局回合会实时展示在这里。
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 max-h-[420px] overflow-y-auto rounded-3xl border border-white/8 bg-slate-950/35">
                    {movePairs.length === 0 ? (
                      <div className="px-4 py-10 text-center text-sm text-slate-400">
                        开始走子后，这里会展示白方与 AI 的每一步。
                      </div>
                    ) : (
                      <div className="divide-y divide-white/8">
                        {movePairs.map((pair) => (
                          <div
                            key={pair.turn}
                            className="grid grid-cols-[58px_1fr_1fr] items-center gap-3 px-4 py-3 text-sm"
                          >
                            <span className="font-semibold text-sky-100">{pair.turn}.</span>
                            <span className="truncate rounded-full bg-white/7 px-3 py-1.5 text-white">
                              {pair.white}
                            </span>
                            <span className="truncate rounded-full bg-white/7 px-3 py-1.5 text-slate-200">
                              {pair.black || "-"}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </section>
      </main>

      {isAuthModalOpen ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/82 p-4 backdrop-blur-md">
          <div className="absolute inset-0" aria-hidden="true" onClick={closeAuthModal} />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-dialog-title"
            className="relative z-10 w-full max-w-lg rounded-[2rem] border border-white/10 bg-slate-950/92 p-6 shadow-[0_30px_120px_rgba(15,23,42,0.55)]"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">
                  账号入口
                </p>
                <h2 id="auth-dialog-title" className="mt-3 text-2xl font-semibold text-white">
                  {authMode === "login" ? "登录继续对局" : "注册新账号"}
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-300">
                  登录后即可累计积分，并在解锁后查看排行榜页面。
                </p>
              </div>
              <button
                type="button"
                onClick={closeAuthModal}
                className="inline-flex h-10 items-center justify-center rounded-full border border-white/12 px-4 text-sm font-semibold text-slate-200 transition hover:border-white/20 hover:bg-white/8"
              >
                关闭
              </button>
            </div>

            <div className="mt-6">
              <AuthPanel
                mode={authMode}
                pending={authPending}
                onModeChange={setAuthMode}
                onAuthenticate={handleAuthenticate}
              />
            </div>
          </div>
        </div>
      ) : null}

      {isImmersiveMode ? (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[radial-gradient(circle_at_top,rgba(56,189,248,0.18),transparent_30%),linear-gradient(180deg,#050816_0%,#040611_100%)] px-4 py-6 sm:px-6">
          <div className="mx-auto flex min-h-full w-full max-w-[1220px] flex-col justify-center gap-6">
            <div className="rounded-[1.75rem] border border-white/10 bg-slate-950/72 p-5 backdrop-blur-2xl">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.26em] text-sky-200/70">
                    全屏对局
                  </p>
                  <p className="mt-2 text-2xl font-semibold text-white">{statusText}</p>
                  {banner ? (
                    <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-300">
                      {banner.text}
                    </p>
                  ) : null}
                </div>
                <div className="text-sm text-slate-300">
                  <p>AI 难度：{difficultyLabels[difficulty]}</p>
                  <p>{user ? `${user.nickname} · ${user.score} 分` : "游客模式"}</p>
                </div>
              </div>
            </div>

            <div className="mx-auto w-full max-w-[min(92vh,860px)]">
              <Chessboard
                fen={fen}
                selectedSquare={selectedSquare}
                legalTargets={legalTargets}
                disabled={isBotThinking || scorePending}
                onSquareClick={handleSquareClick}
              />
            </div>

            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={handleUndo}
                disabled={!canUndo || isBotThinking}
                className="inline-flex min-h-14 items-center justify-center rounded-[1.4rem] border border-white/12 bg-white/6 px-5 text-sm font-semibold text-slate-100 transition hover:border-white/20 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45"
              >
                悔棋
              </button>
              <button
                type="button"
                onClick={handleRestart}
                disabled={scorePending}
                className="inline-flex min-h-14 items-center justify-center rounded-[1.4rem] bg-gradient-to-r from-sky-500 via-cyan-400 to-indigo-500 px-5 text-sm font-semibold text-white shadow-[0_12px_36px_rgba(56,189,248,0.3)] transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-65"
              >
                重开
              </button>
              <button
                type="button"
                onClick={() => setIsImmersiveMode(false)}
                className="inline-flex min-h-14 items-center justify-center rounded-[1.4rem] border border-cyan-400/25 bg-cyan-400/10 px-5 text-sm font-semibold text-cyan-100 transition hover:border-cyan-300/40 hover:bg-cyan-400/16"
              >
                取消全屏
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
