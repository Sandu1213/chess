"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Chess, type Square } from "chess.js";
import { useEffect, useRef, useState } from "react";
import { AuthDialog } from "@/components/auth-dialog";
import { BoardThemeSelector } from "@/components/board-theme-selector";
import { Chessboard } from "@/components/chessboard";
import { useLocale } from "@/components/locale-provider";
import { SiteHeader } from "@/components/site-header";
import {
  boardThemeStorageKey,
  defaultBoardTheme,
  isBoardTheme,
  type BoardTheme,
} from "@/lib/board-theme";
import type { Difficulty } from "@/lib/chess-bot";
import type { PracticeSessionState } from "@/lib/practice";
import type { PublicUser } from "@/lib/store";

type AuthMode = "register" | "login";
type MovePair = { turn: number; white: string; black: string };
type BannerState = { tone: "info" | "success" | "error"; text: string } | null;

function buildMovePairs(history: string[]) {
  const pairs: MovePair[] = [];
  for (let index = 0; index < history.length; index += 2) {
    pairs.push({ turn: index / 2 + 1, white: history[index], black: history[index + 1] ?? "" });
  }
  return pairs;
}

function getBannerClasses(tone: NonNullable<BannerState>["tone"]) {
  if (tone === "success") return "border-emerald-400/20 bg-emerald-400/10 text-emerald-200";
  if (tone === "error") return "border-rose-400/20 bg-rose-400/10 text-rose-200";
  return "border-sky-400/20 bg-sky-400/10 text-sky-100";
}

function normalizeRedirectPath(path: string | null) {
  if (!path || !path.startsWith("/") || path.startsWith("//")) return null;
  return path;
}

function getInitialBoardTheme() {
  if (typeof window === "undefined") return defaultBoardTheme;
  try {
    const storedTheme = window.localStorage.getItem(boardThemeStorageKey);
    return storedTheme && isBoardTheme(storedTheme) ? storedTheme : defaultBoardTheme;
  } catch {
    return defaultBoardTheme;
  }
}

function getDifficultyLabels(locale: "zh" | "en"): Record<Difficulty, string> {
  return locale === "zh"
    ? { easy: "\u5165\u95e8", medium: "\u8fdb\u9636", hard: "\u5927\u5e08" }
    : { easy: "Starter", medium: "Advanced", hard: "Master" };
}

type ChessArenaProps = { initialUser: PublicUser | null };

export function ChessArena({ initialUser }: ChessArenaProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { locale } = useLocale();
  const winReportedRef = useRef(false);

  const copy =
    locale === "zh"
      ? {
          badge: "\u966a\u7ec3\u6a21\u5f0f",
          title: "AI \u56fd\u9645\u8c61\u68cb\u966a\u7ec3",
          desc: "\u672a\u767b\u5f55\u4e5f\u80fd\u76f4\u63a5\u5f00\u5c40\uff0c\u767b\u5f55\u540e\u7684\u80dc\u5c40\u4f1a\u8ba1\u5165\u79ef\u5206\u4e0e\u6392\u884c\u699c\u3002",
          initBanner: "\u672a\u767b\u5f55\u4e5f\u53ef\u4ee5\u76f4\u63a5\u5f00\u59cb\u5bf9\u7ec3\u3002",
          account: "\u8d26\u53f7\u8fdb\u5ea6",
          progress: "\u89e3\u9501\u8fdb\u5ea6",
          status: "\u5f53\u524d\u72b6\u6001",
          white: "\u4f60\u6267\u767d\u68cb",
          ai: (label: string) => `AI \u96be\u5ea6\uff1a${label}`,
          difficulty: "\u96be\u5ea6",
          undo: "\u6094\u68cb",
          start: "\u5f00\u59cb\u5bf9\u7ec3",
          restart: "\u91cd\u5f00",
          fullscreen: "\u5168\u5c4f\u68cb\u76d8",
          exitFullscreen: "\u53d6\u6d88\u5168\u5c4f",
          theme: "\u966a\u7ec3\u3001\u771f\u4eba\u5bf9\u6218\u548c\u5168\u5c4f\u68cb\u76d8\u5171\u4eab\u540c\u4e00\u5957\u4e3b\u9898\u3002",
          info: "\u5bf9\u5c40\u4fe1\u606f",
          turns: "\u5df2\u5b8c\u6210\u56de\u5408\u6570",
          moves: "\u7740\u6cd5\u8bb0\u5f55",
          movesEmpty: "\u5f00\u59cb\u843d\u5b50\u540e\uff0c\u8fd9\u91cc\u4f1a\u8bb0\u5f55\u53cc\u65b9\u7684\u7740\u6cd5\u3002",
          noSessionTitle: "\u5f53\u524d\u8fd8\u6ca1\u6709\u5bf9\u7ec3\u68cb\u5c40",
          noSessionBody: "\u521d\u59cb\u5316\u5931\u8d25\u65f6\uff0c\u70b9\u51fb\u4e0b\u65b9\u6309\u94ae\u5373\u53ef\u4ee5\u6e38\u5ba2\u8eab\u4efd\u91cd\u65b0\u5f00\u59cb\u3002",
          guestWin: "\u6e38\u5ba2\u6a21\u5f0f\u83b7\u80dc\u4e0d\u4f1a\u7d2f\u8ba1\u79ef\u5206\uff0c\u767b\u5f55\u540e\u518d\u8d62\u5373\u53ef\u4e0a\u699c\u3002",
          scoreDone: "\u4f60\u5df2\u89e3\u9501\u6392\u884c\u699c\u3002",
          scoreGap: (gap: number) => `\u518d\u8d62 ${gap} \u5206\u5373\u53ef\u89e3\u9501\u6392\u884c\u699c\u3002`,
          towardBoard: (gap: number) =>
            gap === 0 ? "\u4f60\u5df2\u8fbe\u5230\u4e0a\u699c\u95e8\u69db\u3002" : `\u518d\u8d62 ${gap} \u5206\u5373\u53ef\u4e0a\u699c\u3002`,
          recentIp: (ip: string) => `\u6700\u8fd1 IP\uff1a${ip}`,
          created: "\u65b0\u7684\u5bf9\u7ec3\u68cb\u5c40\u5df2\u5f00\u59cb\u3002",
          changed: (label: string) => `\u96be\u5ea6\u5df2\u5207\u6362\u4e3a ${label}\u3002`,
          undoDone: "\u5df2\u6094\u68cb\u5230\u4e0a\u4e00\u4e2a\u53ef\u64cd\u4f5c\u56de\u5408\u3002",
          registerDone: "\u6ce8\u518c\u5b8c\u6210\uff0c\u5df2\u81ea\u52a8\u767b\u5f55\u3002",
          loginDone: (nickname: string) => `\u6b22\u8fce\u56de\u6765\uff0c${nickname}\u3002`,
          logoutDone: "\u5df2\u9000\u51fa\u767b\u5f55\uff0c\u4f60\u4ecd\u53ef\u7ee7\u7eed\u6e38\u5ba2\u5bf9\u7ec3\u3002",
          needVersus: "\u767b\u5f55\u540e\u624d\u80fd\u8fdb\u5165\u771f\u4eba\u5bf9\u6218\u3002",
          needLeaderboard: "\u767b\u5f55\u540e\u624d\u80fd\u67e5\u770b\u6392\u884c\u699c\u3002",
          statusReady: "\u70b9\u51fb\u201c\u5f00\u59cb\u5bf9\u7ec3\u201d\u4ee5\u521b\u5efa\u65b0\u68cb\u5c40\u3002",
          statusBusy: "\u6b63\u5728\u521b\u5efa\u6216\u540c\u6b65\u5bf9\u5c40...",
          statusWin: "\u5bf9\u5c40\u7ed3\u675f\uff0c\u4f60\u8d62\u4e0b\u4e86\u8fd9\u76d8\u3002",
          statusLose: "\u5bf9\u5c40\u7ed3\u675f\uff0cAI \u8d62\u4e0b\u4e86\u8fd9\u76d8\u3002",
          statusDraw: "\u5bf9\u5c40\u7ed3\u675f\uff0c\u53cc\u65b9\u548c\u68cb\u3002",
          statusCheck: "\u5f53\u524d\u5c40\u9762\u6b63\u5904\u4e8e\u5c06\u519b\u72b6\u6001\u3002",
          statusTurn: "\u8f6e\u5230\u4f60\u8d70\u5b50\u3002",
          failed: {
            request: "\u8bf7\u6c42\u5931\u8d25\u3002",
            create: "\u521b\u5efa\u5bf9\u7ec3\u5931\u8d25\u3002",
            move: "\u843d\u5b50\u5931\u8d25\u3002",
            undo: "\u6094\u68cb\u5931\u8d25\u3002",
            auth: "\u767b\u5f55\u6216\u6ce8\u518c\u5931\u8d25\u3002",
            logout: "\u9000\u51fa\u767b\u5f55\u5931\u8d25\u3002",
          },
          working: "\u5904\u7406\u4e2d...",
          points: "\u5206",
        }
      : {
          badge: "Practice Mode",
          title: "AI Chess Practice",
          desc: "Start immediately as a guest. Signed-in wins count toward your score and the leaderboard.",
          initBanner: "Guests can start practice immediately.",
          account: "Account progress",
          progress: "Unlock progress",
          status: "Current status",
          white: "You play White",
          ai: (label: string) => `AI level: ${label}`,
          difficulty: "Difficulty",
          undo: "Undo",
          start: "Start practice",
          restart: "Restart",
          fullscreen: "Fullscreen board",
          exitFullscreen: "Exit fullscreen",
          theme: "Practice, PvP, and fullscreen boards all share the same theme.",
          info: "Match info",
          turns: "Completed turns",
          moves: "Move history",
          movesEmpty: "Moves will appear here once the game starts.",
          noSessionTitle: "No practice game yet",
          noSessionBody: "If session creation fails, use the button below to start a new guest game.",
          guestWin: "Guest wins do not add score. Sign in and win again to reach the leaderboard.",
          scoreDone: "You have unlocked the leaderboard.",
          scoreGap: (gap: number) => `Win ${gap} more point${gap === 1 ? "" : "s"} to unlock the leaderboard.`,
          towardBoard: (gap: number) =>
            gap === 0 ? "You have reached the leaderboard threshold." : `Win ${gap} more point${gap === 1 ? "" : "s"} to enter the leaderboard.`,
          recentIp: (ip: string) => `Recent IP: ${ip}`,
          created: "A new practice game has started.",
          changed: (label: string) => `Difficulty switched to ${label}.`,
          undoDone: "Undid to the previous playable turn.",
          registerDone: "Account created and signed in.",
          loginDone: (nickname: string) => `Welcome back, ${nickname}.`,
          logoutDone: "Signed out. You can keep practicing as a guest.",
          needVersus: "Sign in to enter live PvP.",
          needLeaderboard: "Sign in to view the leaderboard.",
          statusReady: "Click start practice to create a new game.",
          statusBusy: "Creating or syncing the practice game...",
          statusWin: "Game over. You won this practice game.",
          statusLose: "Game over. The AI won this practice game.",
          statusDraw: "Game over. The practice game ended in a draw.",
          statusCheck: "The current position is in check.",
          statusTurn: "Your move.",
          failed: {
            request: "Request failed.",
            create: "Unable to create the practice game.",
            move: "Move failed.",
            undo: "Undo failed.",
            auth: "Sign-in or registration failed.",
            logout: "Sign-out failed.",
          },
          working: "Working...",
          points: "pts",
        };

  const difficultyLabels = getDifficultyLabels(locale);
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [practice, setPractice] = useState<PracticeSessionState | null>(null);
  const [user, setUser] = useState<PublicUser | null>(initialUser);
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [authPending, setAuthPending] = useState(false);
  const [authErrorMessage, setAuthErrorMessage] = useState<string | null>(null);
  const [actionPending, setActionPending] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [postAuthRedirect, setPostAuthRedirect] = useState<string | null>(null);
  const [isImmersiveMode, setIsImmersiveMode] = useState(false);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [legalTargets, setLegalTargets] = useState<string[]>([]);
  const [boardTheme, setBoardTheme] = useState<BoardTheme>(defaultBoardTheme);
  const [banner, setBanner] = useState<BannerState>(null);

  useEffect(() => {
    setBanner((current) => current ?? { tone: "info", text: copy.initBanner });
  }, [copy.initBanner]);

  useEffect(() => {
    setBoardTheme(getInitialBoardTheme());
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(boardThemeStorageKey, boardTheme);
    } catch {}
  }, [boardTheme]);


  function closeAuthModal() {
    setIsAuthModalOpen(false);
    setPostAuthRedirect(null);
    setAuthErrorMessage(null);
  }

  function handleAuthModeChange(mode: AuthMode) {
    setAuthMode(mode);
    setAuthErrorMessage(null);
  }

  function getStatusText(session: PracticeSessionState | null) {
    if (!session) return actionPending ? copy.statusBusy : copy.statusReady;
    if (actionPending) return copy.statusBusy;
    if (session.status === "finished") {
      if (session.winner === "player") return copy.statusWin;
      if (session.winner === "bot") return copy.statusLose;
      return copy.statusDraw;
    }
    return new Chess(session.fen).isCheck() ? copy.statusCheck : copy.statusTurn;
  }

  async function fetchJson<T>(input: RequestInfo | URL, init?: RequestInit) {
    const response = await fetch(input, {
      cache: "no-store",
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
    const payload = (await response.json().catch(() => ({}))) as T & { message?: string };
    if (!response.ok) throw new Error(payload.message || copy.failed.request);
    return payload;
  }

  async function createSession(nextDifficulty = difficulty, successMessage?: string) {
    setActionPending(true);
    try {
      const payload = await fetchJson<{ session: PracticeSessionState }>("/api/game/session", {
        method: "POST",
        body: JSON.stringify({ difficulty: nextDifficulty }),
      });
      winReportedRef.current = false;
      setPractice(payload.session);
      setSelectedSquare(null);
      setLegalTargets([]);
      if (successMessage) setBanner({ tone: "info", text: successMessage });
      return true;
    } catch (error) {
      setPractice(null);
      setSelectedSquare(null);
      setLegalTargets([]);
      setBanner({ tone: "error", text: error instanceof Error ? error.message : copy.failed.create });
      return false;
    } finally {
      setActionPending(false);
    }
  }
  useEffect(() => {
    void createSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const auth = searchParams.get("auth");
    if (auth !== "login" && auth !== "register") return;

    setAuthMode(auth);
    setAuthErrorMessage(null);
    setIsAuthModalOpen(true);
    setPostAuthRedirect(normalizeRedirectPath(searchParams.get("redirect")));

    const nextParams = new URLSearchParams(searchParams.toString());
    nextParams.delete("auth");
    nextParams.delete("redirect");
    const nextQuery = nextParams.toString();
    router.replace(nextQuery ? `/?${nextQuery}` : "/", { scroll: false });
  }, [router, searchParams]);

  useEffect(() => {
    if (!isAuthModalOpen && !isImmersiveMode) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isAuthModalOpen, isImmersiveMode]);

  useEffect(() => {
    function handleKeydown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (isAuthModalOpen) {
        closeAuthModal();
        return;
      }
      if (isImmersiveMode) setIsImmersiveMode(false);
    }

    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, [isAuthModalOpen, isImmersiveMode]);

  async function maybeRecordWin(nextSession: PracticeSessionState) {
    if (nextSession.winner !== "player") {
      setBanner({ tone: nextSession.winner === "bot" ? "error" : "info", text: nextSession.winner === "bot" ? copy.statusLose : copy.statusDraw });
      return;
    }

    if (!user) {
      setBanner({ tone: "success", text: copy.guestWin });
      return;
    }

    if (nextSession.rewarded || winReportedRef.current) return;
    winReportedRef.current = true;

    try {
      const payload = await fetchJson<{ user: PublicUser }>("/api/game/win", {
        method: "POST",
        body: JSON.stringify({ sessionId: nextSession.id }),
      });
      const gap = Math.max(0, 10 - payload.user.score);
      setUser(payload.user);
      setPractice((current) => (current ? { ...current, rewarded: true } : current));
      setBanner({ tone: "success", text: gap === 0 ? copy.scoreDone : copy.scoreGap(gap) });
    } catch (error) {
      const message = error instanceof Error ? error.message : copy.failed.request;
      const recovered = await recoverPracticeSessionIfNeeded(message);

      if (!recovered) {
        setBanner({ tone: "error", text: message });
      }
    }
  }

  function isMissingPracticeSessionMessage(message: string) {
    return (
      message.includes("Missing practice session id.") ||
      message.includes("\u7f3a\u5c11\u7ec3\u4e60\u5bf9\u5c40\u7f16\u53f7") ||
      message.includes("\u7ec3\u4e60\u5bf9\u5c40\u5df2\u5931\u6548")
    );
  }

  async function recoverPracticeSessionIfNeeded(message: string) {
    if (!isMissingPracticeSessionMessage(message)) {
      return false;
    }

    return createSession(difficulty, copy.created);
  }

  async function handleSquareClick(square: string) {
    if (!practice || practice.status !== "playing" || actionPending) return;

    const game = new Chess(practice.fen);
    const clickedPiece = game.get(square as Square);

    if (!selectedSquare) {
      if (clickedPiece?.color === "w") {
        setSelectedSquare(square);
        setLegalTargets(game.moves({ square: square as Square, verbose: true }).map((move) => move.to));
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
      setLegalTargets(game.moves({ square: square as Square, verbose: true }).map((move) => move.to));
      return;
    }

    const move = game.move({ from: selectedSquare as Square, to: square as Square, promotion: "q" });
    if (!move) return;

    setActionPending(true);
    setSelectedSquare(null);
    setLegalTargets([]);

    try {
      const payload = await fetchJson<{ session: PracticeSessionState }>("/api/game/session", {
        method: "PATCH",
        body: JSON.stringify({
          action: "move",
          sessionId: practice.id,
          from: move.from,
          to: move.to,
          promotion: move.promotion,
          difficulty,
        }),
      });
      setPractice(payload.session);
      if (payload.session.status === "finished") await maybeRecordWin(payload.session);
    } catch (error) {
      const message = error instanceof Error ? error.message : copy.failed.move;
      const recovered = await recoverPracticeSessionIfNeeded(message);

      if (!recovered) {
        setBanner({ tone: "error", text: message });
      }
    } finally {
      setActionPending(false);
    }
  }

  async function handleUndo() {
    if (!practice) return;
    setActionPending(true);
    try {
      const payload = await fetchJson<{ session: PracticeSessionState }>("/api/game/session", {
        method: "PATCH",
        body: JSON.stringify({ action: "undo", sessionId: practice.id }),
      });
      setPractice(payload.session);
      setSelectedSquare(null);
      setLegalTargets([]);
      setBanner({ tone: "info", text: copy.undoDone });
    } catch (error) {
      const message = error instanceof Error ? error.message : copy.failed.undo;
      const recovered = await recoverPracticeSessionIfNeeded(message);

      if (!recovered) {
        setBanner({ tone: "error", text: message });
      }
    } finally {
      setActionPending(false);
    }
  }

  async function handleRestart() {
    await createSession(difficulty, copy.created);
  }

  async function handleSetDifficulty(value: Difficulty) {
    setDifficulty(value);
    setBanner({ tone: "info", text: copy.changed(difficultyLabels[value]) });
    if (!practice) return;
    try {
      const payload = await fetchJson<{ session: PracticeSessionState }>("/api/game/session", {
        method: "PATCH",
        body: JSON.stringify({ action: "set-difficulty", sessionId: practice.id, difficulty: value }),
      });
      setPractice(payload.session);
    } catch (error) {
      const message = error instanceof Error ? error.message : copy.failed.request;
      const recovered = await recoverPracticeSessionIfNeeded(message);

      if (!recovered) {
        setBanner({ tone: "error", text: message });
      }
    }
  }

  async function handleAuthenticate(mode: AuthMode, nickname: string, password: string) {
    setAuthPending(true);
    try {
      const payload = await fetchJson<{ user: PublicUser }>(`/api/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify({ nickname, password }),
      });
      const redirectPath = postAuthRedirect;
      setUser(payload.user);
      setAuthErrorMessage(null);
      closeAuthModal();
      setBanner({ tone: "success", text: mode === "register" ? copy.registerDone : copy.loginDone(payload.user.nickname) });
      if (redirectPath) router.push(redirectPath);
    } catch (error) {
      const message = error instanceof Error ? error.message : copy.failed.auth;
      setAuthErrorMessage(message);
      setBanner({ tone: "error", text: message });
    } finally {
      setAuthPending(false);
    }
  }

  async function handleLogout() {
    setAuthPending(true);
    try {
      await fetchJson<{ ok: true }>("/api/auth/logout", { method: "POST", body: JSON.stringify({}) });
      setUser(null);
      setPractice(null);
      setSelectedSquare(null);
      setLegalTargets([]);
      setIsImmersiveMode(false);

      await createSession(difficulty, copy.logoutDone);
    } catch (error) {
      setBanner({ tone: "error", text: error instanceof Error ? error.message : copy.failed.logout });
    } finally {
      setAuthPending(false);
    }
  }

  function openAuthModal(mode: AuthMode, redirectPath?: string) {
    setAuthMode(mode);
    setAuthErrorMessage(null);
    setIsAuthModalOpen(true);
    setPostAuthRedirect(normalizeRedirectPath(redirectPath ?? null));
  }

  function handleOpenVersus() {
    if (!user) {
      setBanner({ tone: "info", text: copy.needVersus });
      openAuthModal("login", "/versus");
      return;
    }
    router.push("/versus");
  }

  function handleOpenLeaderboard() {
    if (!user) {
      setBanner({ tone: "info", text: copy.needLeaderboard });
      openAuthModal("login", "/leaderboard");
      return;
    }
    router.push("/leaderboard");
  }

  const movePairs = practice ? buildMovePairs(practice.moves) : [];
  const canUndo = Boolean(practice && practice.status === "playing" && practice.snapshotCount > 1 && !actionPending);
  const canFullscreen = Boolean(practice);
  const scoreGap = user ? Math.max(0, 10 - user.score) : 0;
  const progress = user ? Math.min(100, (user.score / 10) * 100) : 0;
  const primaryLabel = practice ? copy.restart : copy.start;

  return (
    <>
      <main className="mx-auto flex min-h-screen w-full max-w-[1600px] flex-col px-4 py-5 sm:px-6 lg:px-8">
        <SiteHeader
          activePage="practice"
          user={user}
          pendingAction={authPending}
          onAuthClick={() => openAuthModal("login")}
          onLogout={() => {
            void handleLogout();
          }}
          onVersusClick={handleOpenVersus}
          onLeaderboardClick={handleOpenLeaderboard}
        />

        <section className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-slate-950/55 px-6 py-8 shadow-[0_30px_120px_rgba(15,23,42,0.45)] backdrop-blur-2xl sm:px-8 lg:px-10">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(56,189,248,0.16),transparent_32%),radial-gradient(circle_at_bottom_right,rgba(99,102,241,0.18),transparent_28%)]" />
          <div className="relative space-y-8">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/20 bg-sky-400/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.25em] text-sky-100">
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_18px_rgba(74,222,128,0.75)]" />
                {copy.badge}
              </div>
              <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">{copy.title}</h1>
              <p className="max-w-3xl text-base leading-7 text-slate-300 sm:text-lg">{copy.desc}</p>
            </div>

            {user ? (
              <div className="grid gap-4 rounded-[1.75rem] border border-white/10 bg-white/6 p-5 lg:grid-cols-[minmax(0,1fr)_240px]">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">{copy.account}</p>
                  <p className="mt-2 text-2xl font-semibold text-white">
                    {user.nickname} {"\u00b7"} {user.score} {copy.points}
                  </p>
                  <p className="mt-2 text-sm leading-6 text-slate-300">{copy.towardBoard(scoreGap)}</p>
                </div>
                <div className="rounded-[1.5rem] border border-emerald-400/15 bg-emerald-400/8 p-4">
                  <div className="flex items-center justify-between text-sm text-slate-200">
                    <span>{copy.progress}</span>
                    <span>{user.score}/10</span>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all" style={{ width: `${progress}%` }} />
                  </div>
                  <p className="mt-3 text-sm text-slate-300">{copy.recentIp(user.lastIp)}</p>
                </div>
              </div>
            ) : null}

            {banner ? (
              <div className={["rounded-[1.5rem] border px-4 py-3 text-sm leading-6", getBannerClasses(banner.tone)].join(" ")}>
                {banner.text}
              </div>
            ) : null}

            <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.75rem] border border-white/10 bg-white/6 p-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.26em] text-sky-200/70">{copy.status}</p>
                    <p className="mt-2 text-lg font-semibold text-white">{getStatusText(practice)}</p>
                  </div>
                  <div className="text-right text-sm text-slate-300">
                    <p>{copy.white}</p>
                    <p>{copy.ai(difficultyLabels[difficulty])}</p>
                  </div>
                </div>

                {!practice ? (
                  <div className="rounded-[1.75rem] border border-dashed border-white/12 bg-slate-950/30 p-5">
                    <p className="text-lg font-semibold text-white">{copy.noSessionTitle}</p>
                    <p className="mt-2 text-sm leading-6 text-slate-300">{copy.noSessionBody}</p>
                    <button
                      type="button"
                      onClick={() => void handleRestart()}
                      disabled={actionPending}
                      className="mt-4 inline-flex min-h-12 items-center justify-center rounded-[1.2rem] bg-gradient-to-r from-sky-500 via-cyan-400 to-indigo-500 px-5 text-sm font-semibold text-white shadow-[0_12px_36px_rgba(56,189,248,0.3)] transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-65"
                    >
                      {actionPending ? copy.working : copy.start}
                    </button>
                  </div>
                ) : null}

                <div className="mx-auto w-full max-w-[960px]">
                  <Chessboard
                    fen={practice?.fen ?? new Chess().fen()}
                    selectedSquare={selectedSquare}
                    legalTargets={legalTargets}
                    disabled={actionPending || !practice || practice.status !== "playing"}
                    onSquareClick={(square) => {
                      void handleSquareClick(square);
                    }}
                    theme={boardTheme}
                  />
                </div>

                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto]">
                  <div className="rounded-[1.75rem] border border-white/10 bg-white/6 p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">{copy.difficulty}</p>
                    <div className="mt-3 flex flex-wrap gap-3">
                      {(Object.entries(difficultyLabels) as Array<[Difficulty, string]>).map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => void handleSetDifficulty(value)}
                          className={[
                            "rounded-full px-4 py-2 text-sm font-semibold transition",
                            value === difficulty
                              ? "bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-[0_10px_30px_rgba(99,102,241,0.35)]"
                              : "border border-white/10 bg-slate-950/45 text-slate-200 hover:border-white/20 hover:bg-white/8",
                          ].join(" ")}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-stretch gap-3">
                    <button type="button" onClick={() => void handleUndo()} disabled={!canUndo} className="inline-flex min-h-14 items-center justify-center rounded-[1.4rem] border border-white/12 bg-white/6 px-5 text-sm font-semibold text-slate-100 transition hover:border-white/20 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45">
                      {copy.undo}
                    </button>
                    <button type="button" onClick={() => void handleRestart()} disabled={actionPending} className="inline-flex min-h-14 items-center justify-center rounded-[1.4rem] bg-gradient-to-r from-sky-500 via-cyan-400 to-indigo-500 px-5 text-sm font-semibold text-white shadow-[0_12px_36px_rgba(56,189,248,0.3)] transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-65">
                      {actionPending ? copy.working : primaryLabel}
                    </button>
                    <button type="button" onClick={() => setIsImmersiveMode(true)} disabled={!canFullscreen} className="inline-flex min-h-14 items-center justify-center rounded-[1.4rem] border border-cyan-400/25 bg-cyan-400/10 px-5 text-sm font-semibold text-cyan-100 transition hover:border-cyan-300/40 hover:bg-cyan-400/16 disabled:cursor-not-allowed disabled:opacity-45">
                      {copy.fullscreen}
                    </button>
                  </div>
                </div>
              </div>

              <aside className="space-y-4">
                <BoardThemeSelector theme={boardTheme} onChange={setBoardTheme} copy={copy.theme} />
                <div className="rounded-[1.75rem] border border-white/10 bg-white/6 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">{copy.info}</p>
                  <p className="mt-2 text-2xl font-semibold text-white">{movePairs.length}</p>
                  <p className="text-sm text-slate-300">{copy.turns}</p>
                </div>
                <div className="rounded-[1.75rem] border border-white/10 bg-white/6 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">{copy.moves}</p>
                  <div className="mt-4 max-h-[420px] overflow-y-auto rounded-3xl border border-white/8 bg-slate-950/35">
                    {movePairs.length === 0 ? (
                      <div className="px-4 py-10 text-center text-sm text-slate-400">{copy.movesEmpty}</div>
                    ) : (
                      <div className="divide-y divide-white/8">
                        {movePairs.map((pair) => (
                          <div key={pair.turn} className="grid grid-cols-[58px_1fr_1fr] items-center gap-3 px-4 py-3 text-sm">
                            <span className="font-semibold text-sky-100">{pair.turn}.</span>
                            <span className="truncate rounded-full bg-white/7 px-3 py-1.5 text-white">{pair.white}</span>
                            <span className="truncate rounded-full bg-white/7 px-3 py-1.5 text-slate-200">{pair.black || "-"}</span>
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

      <AuthDialog
        open={isAuthModalOpen}
        mode={authMode}
        pending={authPending}
        errorMessage={authErrorMessage}
        onClose={closeAuthModal}
        onModeChange={handleAuthModeChange}
        onAuthenticate={handleAuthenticate}
        onErrorDismiss={() => setAuthErrorMessage(null)}
      />

      {isImmersiveMode ? (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[radial-gradient(circle_at_top,rgba(56,189,248,0.18),transparent_30%),linear-gradient(180deg,#050816_0%,#040611_100%)] px-4 py-6 sm:px-6">
          <div className="mx-auto flex min-h-full w-full max-w-[1100px] flex-col items-center justify-center gap-6">
            <div className="mx-auto w-full max-w-[min(92vh,860px)]">
              <Chessboard
                fen={practice?.fen ?? new Chess().fen()}
                selectedSquare={selectedSquare}
                legalTargets={legalTargets}
                disabled={actionPending || !practice || practice.status !== "playing"}
                onSquareClick={(square) => {
                  void handleSquareClick(square);
                }}
                theme={boardTheme}
              />
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              <button type="button" onClick={() => void handleUndo()} disabled={!canUndo} className="inline-flex min-h-14 items-center justify-center rounded-[1.4rem] border border-white/12 bg-white/6 px-5 text-sm font-semibold text-slate-100 transition hover:border-white/20 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45">
                {copy.undo}
              </button>
              <button type="button" onClick={() => void handleRestart()} disabled={actionPending} className="inline-flex min-h-14 items-center justify-center rounded-[1.4rem] bg-gradient-to-r from-sky-500 via-cyan-400 to-indigo-500 px-5 text-sm font-semibold text-white shadow-[0_12px_36px_rgba(56,189,248,0.3)] transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-65">
                {actionPending ? copy.working : primaryLabel}
              </button>
              <button type="button" onClick={() => setIsImmersiveMode(false)} className="inline-flex min-h-14 items-center justify-center rounded-[1.4rem] border border-cyan-400/25 bg-cyan-400/10 px-5 text-sm font-semibold text-cyan-100 transition hover:border-cyan-300/40 hover:bg-cyan-400/16">
                {copy.exitFullscreen}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}


