"use client";

import { Chess, type Square } from "chess.js";
import { useEffect, useRef, useState } from "react";
import { AuthPanel } from "@/components/auth-panel";
import { Chessboard } from "@/components/chessboard";
import { LeaderboardPanel } from "@/components/leaderboard-panel";
import {
  chooseBotMove,
  difficultyLabels,
  type Difficulty,
} from "@/lib/chess-bot";
import type { LeaderboardEntry, PublicUser } from "@/lib/store";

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
    return game.turn() === "b" ? "将死！你赢下了这盘对局。" : "将死！机器人拿下了本局。";
  }

  if (game.isStalemate()) {
    return "和棋：无子可动。";
  }

  if (game.isDraw()) {
    return "和棋：当前局面满足和棋条件。";
  }

  if (isBotThinking) {
    return game.isCheck() ? "你已将军，机器人正在思考应对。" : "机器人正在思考下一步。";
  }

  return game.isCheck() ? "轮到你，当前正在被将军。" : "轮到你落子，白方先行。";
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

type ChessArenaProps = {
  initialLeaderboard: LeaderboardEntry[];
  initialUser: PublicUser | null;
};

export function ChessArena({
  initialLeaderboard,
  initialUser,
}: ChessArenaProps) {
  const gameRef = useRef(new Chess());
  const snapshotsRef = useRef<string[]>([startFen]);
  const timerRef = useRef<number | null>(null);
  const winReportedRef = useRef(false);

  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [user, setUser] = useState<PublicUser | null>(initialUser);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(initialLeaderboard);
  const [authMode, setAuthMode] = useState<AuthMode>("register");
  const [authPending, setAuthPending] = useState(false);
  const [scorePending, setScorePending] = useState(false);
  const [isBotThinking, setIsBotThinking] = useState(false);
  const [fen, setFen] = useState(startFen);
  const [movePairs, setMovePairs] = useState<MovePair[]>([]);
  const [snapshots, setSnapshots] = useState<string[]>([startFen]);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [legalTargets, setLegalTargets] = useState<string[]>([]);
  const [statusText, setStatusText] = useState("轮到你落子，白方先行。");
  const [banner, setBanner] = useState<BannerState>({
    tone: "info",
    text: "点击白方棋子开始对局，支持悔棋、重开与难度切换。",
  });

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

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

  async function refreshLeaderboard() {
    const response = await fetch("/api/leaderboard", { cache: "no-store" });
    const payload = (await response.json()) as {
      leaderboard?: LeaderboardEntry[];
    };

    if (response.ok && payload.leaderboard) {
      setLeaderboard(payload.leaderboard);
    }
  }

  async function handleGameOver() {
    const game = gameRef.current;
    const playerWon = game.isCheckmate() && game.turn() === "b";

    if (playerWon) {
      if (!user) {
        setBanner({
          tone: "success",
          text: "你赢了！注册或登录后即可累计积分，并在 10 分后进入排行榜。",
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
          leaderboard?: LeaderboardEntry[];
          message?: string;
          user?: PublicUser;
        };

        if (!response.ok || !payload.user) {
          throw new Error(payload.message || "积分记录失败。");
        }

        setUser(payload.user);

        if (payload.leaderboard) {
          setLeaderboard(payload.leaderboard);
        } else {
          await refreshLeaderboard();
        }

        const gap = Math.max(0, 10 - payload.user.score);
        setBanner({
          tone: "success",
          text:
            gap === 0
              ? "胜利！积分 +1，你已具备上榜资格。"
              : `胜利！积分 +1，距离排行榜还差 ${gap} 分。`,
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
        text: "本局结束：机器人获胜。试试悔棋或切换难度重开。",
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
      text: "已悔棋，你可以重新组织这波攻势。",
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
      text: "新对局已开始，祝你这盘旗开得胜。",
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
        leaderboard?: LeaderboardEntry[];
        message?: string;
        user?: PublicUser;
      };

      if (!response.ok || !payload.user) {
        throw new Error(payload.message || "认证失败。");
      }

      setUser(payload.user);

      if (payload.leaderboard) {
        setLeaderboard(payload.leaderboard);
      } else {
        await refreshLeaderboard();
      }

      setBanner({
        tone: "success",
        text:
          mode === "register"
            ? "注册成功，胜利积分将从当前账号开始累计。"
            : `欢迎回来，${payload.user.nickname}。`,
      });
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
      await refreshLeaderboard();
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

  const canUndo = snapshots.length > 1 && !scorePending;
  const difficultyOptions = Object.entries(difficultyLabels) as Array<[Difficulty, string]>;

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[1500px] flex-col px-4 py-6 sm:px-6 lg:px-8">
      <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-slate-950/55 px-6 py-8 shadow-[0_30px_120px_rgba(15,23,42,0.45)] backdrop-blur-2xl sm:px-8 lg:px-10">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(56,189,248,0.16),transparent_32%),radial-gradient(circle_at_bottom_right,rgba(99,102,241,0.18),transparent_28%)]" />
        <div className="relative grid gap-10 xl:grid-cols-[minmax(0,1.2fr)_420px]">
          <div className="space-y-6">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/20 bg-sky-400/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.25em] text-sky-100">
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_18px_rgba(74,222,128,0.75)]" />
                Knightline Chess Arena
              </div>
              <div className="max-w-3xl space-y-4">
                <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">
                  现代化国际象棋对战网站
                </h1>
                <p className="max-w-2xl text-base leading-7 text-slate-300 sm:text-lg">
                  与三档 AI 机器人实时对练，支持悔棋、重开、注册积分与排行榜。每次胜利积 1
                  分，满 10 分即可冲榜，实时展示昵称、IP 与分数。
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
                  注册累计积分
                </span>
                <span className="rounded-full border border-white/10 bg-white/8 px-4 py-2">
                  Top 30 排行榜
                </span>
              </div>
            </div>

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_310px]">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.75rem] border border-white/10 bg-white/6 p-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.26em] text-sky-200/70">
                      当前状态
                    </p>
                    <p className="mt-2 text-lg font-semibold text-white">{statusText}</p>
                  </div>
                  <div className="text-right text-sm text-slate-300">
                    <p>执棋方：你使用白方</p>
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

                <Chessboard
                  fen={fen}
                  selectedSquare={selectedSquare}
                  legalTargets={legalTargets}
                  disabled={isBotThinking || scorePending}
                  onSquareClick={handleSquareClick}
                />

                <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto]">
                  <div className="rounded-[1.75rem] border border-white/10 bg-white/6 p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">
                      机器人难度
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
                                text: `难度已切换为 ${label}，新的机器人策略即刻生效。`,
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

                  <div className="flex items-stretch gap-3">
                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={!canUndo || isBotThinking}
                      className="inline-flex h-full min-h-14 items-center justify-center rounded-[1.4rem] border border-white/12 bg-white/6 px-5 text-sm font-semibold text-slate-100 transition hover:border-white/20 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      悔棋
                    </button>
                    <button
                      type="button"
                      onClick={handleRestart}
                      className="inline-flex h-full min-h-14 items-center justify-center rounded-[1.4rem] bg-gradient-to-r from-sky-500 via-cyan-400 to-indigo-500 px-5 text-sm font-semibold text-white shadow-[0_12px_36px_rgba(56,189,248,0.3)] transition hover:scale-[1.01]"
                    >
                      重开
                    </button>
                  </div>
                </div>
              </div>

              <aside className="space-y-4">
                <div className="rounded-[1.75rem] border border-white/10 bg-white/6 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">
                        局面信息
                      </p>
                      <p className="mt-2 text-2xl font-semibold text-white">{movePairs.length}</p>
                      <p className="text-sm text-slate-300">已完成回合数</p>
                    </div>
                    <div className="text-right text-sm text-slate-300">
                      <p>{isBotThinking ? "机器人思考中" : "等待你的落子"}</p>
                      <p>{scorePending ? "积分写入中" : "局面实时同步"}</p>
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
                  <div className="mt-4 max-h-[320px] overflow-y-auto rounded-3xl border border-white/8 bg-slate-950/35">
                    {movePairs.length === 0 ? (
                      <div className="px-4 py-10 text-center text-sm text-slate-400">
                        开始走子后，这里会展示白方与机器人的每一步。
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
                              {pair.black || "—"}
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

          <div className="space-y-5">
            <AuthPanel
              mode={authMode}
              pending={authPending}
              user={user}
              onModeChange={setAuthMode}
              onAuthenticate={handleAuthenticate}
              onLogout={handleLogout}
            />
            <LeaderboardPanel currentUserId={user?.id} entries={leaderboard} />
          </div>
        </div>
      </section>
    </main>
  );
}
