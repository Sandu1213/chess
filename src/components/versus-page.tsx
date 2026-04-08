"use client";

import { useRouter } from "next/navigation";
import { Chess, type Square } from "chess.js";
import { useEffect, useRef, useState } from "react";
import { BoardThemeSelector } from "@/components/board-theme-selector";
import { Chessboard } from "@/components/chessboard";
import { useLocale } from "@/components/locale-provider";
import { PvpResultModal } from "@/components/pvp-result-modal";
import { SiteHeader } from "@/components/site-header";
import {
  boardThemeStorageKey,
  defaultBoardTheme,
  isBoardTheme,
  type BoardTheme,
} from "@/lib/board-theme";
import type { RoomClient, RoomSummary } from "@/lib/pvp";
import type { PublicUser } from "@/lib/store";

type MovePair = { turn: number; white: string; black: string };
type BannerState = { tone: "info" | "success" | "error"; text: string } | null;
type ResultState = {
  open: boolean;
  tone: "success" | "error" | "draw";
  title: string;
  message: string;
  detail: string;
  roomId: string | null;
};

type TimeoutWarningState = { eventId: number; strike: number } | null;

function buildMovePairs(history: string[]) {
  const pairs: MovePair[] = [];
  for (let index = 0; index < history.length; index += 2) {
    pairs.push({ turn: index / 2 + 1, white: history[index], black: history[index + 1] ?? "" });
  }
  return pairs;
}

function formatRoomTime(value: string, locale: "zh" | "en") {
  return new Date(value).toLocaleString(locale === "zh" ? "zh-CN" : "en-US", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getBannerClasses(tone: NonNullable<BannerState>["tone"]) {
  if (tone === "success") return "border-emerald-400/20 bg-emerald-400/10 text-emerald-200";
  if (tone === "error") return "border-rose-400/20 bg-rose-400/10 text-rose-200";
  return "border-sky-400/20 bg-sky-400/10 text-sky-100";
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

function formatCountdownValue(seconds: number) {
  const safeSeconds = Math.max(0, seconds);
  const mins = Math.floor(safeSeconds / 60)
    .toString()
    .padStart(2, "0");
  const secs = String(safeSeconds % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

type VersusPageProps = { initialUser: PublicUser };

export function VersusPage({ initialUser }: VersusPageProps) {
  const router = useRouter();
  const { locale } = useLocale();
  const previousRoomRef = useRef<RoomClient | null>(null);
  const roomIdRef = useRef<string | null>(null);
  const seenTimeoutEventRef = useRef<number | null>(null);

  const copy =
    locale === "zh"
      ? {
          initBanner: "\u767b\u5f55\u540e\u53ef\u4ee5\u81ea\u4e3b\u5f00\u623f\u6216\u52a0\u5165\u623f\u95f4\uff0c\u6389\u7ebf\u548c\u4e3b\u52a8\u79bb\u5f00\u90fd\u4f1a\u76f4\u63a5\u5224\u8d1f\u3002",
          failed: { request: "\u8bf7\u6c42\u5931\u8d25\u3002", sync: "\u771f\u4eba\u5bf9\u6218\u540c\u6b65\u5931\u8d25\u3002", logout: "\u9000\u51fa\u5931\u8d25\u3002", create: "\u521b\u5efa\u623f\u95f4\u5931\u8d25\u3002", join: "\u52a0\u5165\u623f\u95f4\u5931\u8d25\u3002", leave: "\u79bb\u5f00\u623f\u95f4\u5931\u8d25\u3002", move: "\u843d\u5b50\u5931\u8d25\u3002" },
          createDone: "\u623f\u95f4\u5df2\u521b\u5efa\uff0c\u7b49\u5f85\u53e6\u4e00\u4f4d\u73a9\u5bb6\u52a0\u5165\u3002",
          joinDone: "\u5df2\u52a0\u5165\u623f\u95f4\uff0c\u5bf9\u5c40\u5f00\u59cb\u3002",
          leaveDone: "\u4f60\u5df2\u79bb\u5f00\u771f\u4eba\u5bf9\u6218\u623f\u95f4\u3002",
          badge: "\u771f\u4eba\u5bf9\u6218",
          title: "\u5728\u7ebf\u771f\u4eba\u56fd\u9645\u8c61\u68cb\u623f\u95f4",
          desc: "\u521b\u5efa\u5f00\u653e\u623f\u95f4\uff0c\u6216\u52a0\u5165\u5176\u4ed6\u73a9\u5bb6\u7684\u7b49\u5f85\u623f\u95f4\u3002\u623f\u95f4\u6700\u591a\u4e24\u4eba\uff0c\u4e0d\u652f\u6301\u65c1\u89c2\u3002",
          idle: "\u521b\u5efa\u6216\u52a0\u5165\u623f\u95f4\u540e\u5373\u53ef\u5f00\u59cb\u771f\u4eba\u5bf9\u6218\u3002",
          waitingHost: "\u623f\u95f4\u5df2\u521b\u5efa\uff0c\u7b49\u5f85\u53e6\u4e00\u4f4d\u73a9\u5bb6\u52a0\u5165\u3002",
          waitingGuest: "\u7b49\u5f85\u623f\u4e3b\u5f00\u59cb\u5bf9\u5c40\u3002",
          win: "\u5bf9\u5c40\u7ed3\u675f\uff0c\u4f60\u8d62\u4e0b\u4e86\u8fd9\u573a\u5bf9\u5c40\u3002",
          lose: "\u5bf9\u5c40\u7ed3\u675f\uff0c\u5bf9\u624b\u8d62\u4e0b\u4e86\u8fd9\u573a\u5bf9\u5c40\u3002",
          draw: "\u5bf9\u5c40\u7ed3\u675f\uff0c\u53cc\u65b9\u548c\u68cb\u3002",
          yourTurn: "\u8f6e\u5230\u4f60\u843d\u5b50\u3002",
          otherTurn: "\u7b49\u5f85\u5bf9\u624b\u843d\u5b50\u3002",
          resultWinTitle: "\u80dc\u5c40\u786e\u8ba4",
          resultWin: "\u4f60\u8d62\u4e0b\u4e86\u8fd9\u573a\u771f\u4eba\u5bf9\u6218\u3002",
          resultForfeit: "\u5bf9\u624b\u5df2\u79bb\u5f00\u623f\u95f4\uff0c\u672c\u5c40\u5224\u5b9a\u4f60\u83b7\u80dc\u3002",
          resultLoseTitle: "\u672c\u5c40\u5931\u5229",
          resultLose: "\u672c\u5c40\u5df2\u7ecf\u7ed3\u675f\uff0c\u4f60\u53ef\u4ee5\u8fd4\u56de\u5927\u5385\u91cd\u65b0\u5f00\u623f\u6216\u7ee7\u7eed\u5339\u914d\u3002",
          resultDrawTitle: "\u548c\u68cb\u6536\u5b98",
          resultDraw: "\u53cc\u65b9\u672a\u5206\u80dc\u8d1f\uff0c\u8fd9\u76d8\u5bf9\u5c40\u4ee5\u548c\u68cb\u6536\u5b98\u3002",
          resultDetail: "\u5bf9\u5c40\u5df2\u7ed3\u675f\u3002",
          roomStatus: "\u623f\u95f4\u72b6\u6001",
          roomLabel: (id: string) => `\u623f\u95f4 ${id}`,
          youWhite: "\u4f60\u6267\u767d\u68cb",
          youBlack: "\u4f60\u6267\u9ed1\u68cb",
          white: "\u767d\u65b9",
          black: "\u9ed1\u65b9",
          online: "\u5728\u7ebf",
          left: "\u5df2\u79bb\u5f00",
          waiting: "\u7b49\u5f85\u52a0\u5165",
          back: "\u8fd4\u56de\u5927\u5385",
          leave: "\u79bb\u5f00\u623f\u95f4",
          roomTheme: "\u5f53\u524d\u623f\u95f4\u68cb\u76d8\u4e0e\u966a\u7ec3\u9875\u9762\u5171\u4eab\u540c\u4e00\u5957\u4e3b\u9898\u3002",
          info: "\u5bf9\u5c40\u4fe1\u606f",
          turnClock: "\u56de\u5408\u5012\u8ba1\u65f6",
          clockPaused: "\u7b49\u5f85\u5f00\u5c40",
          timeoutStrikes: "\u8d85\u65f6\u6b21\u6570",
          yourStrikes: (count: number, max: number) => `\u4f60\uff1a${count}/${max}`,
          opponentStrikes: (count: number, max: number) => `\u5bf9\u624b\uff1a${count}/${max}`,
          timeoutWarningBadge: "\u56de\u5408\u63d0\u9192",
          timeoutWarningTitle: "\u5df2\u8d85\u65f6",
          timeoutWarningBody: (strike: number, max: number) => `\u672c\u56de\u5408\u5df2\u8bb0\u4e3a\u7b2c ${strike}/${max} \u6b21\u8d85\u65f6\u3002`,
          timeoutWarningDetail: (seconds: number) => `\u7cfb\u7edf\u5df2\u91cd\u65b0\u5f00\u59cb ${seconds} \u79d2\u5012\u8ba1\u65f6\uff0c\u8bf7\u5c3d\u5feb\u5b8c\u6210\u672c\u56de\u5408\u843d\u5b50\u3002\u8fde\u7eed\u8d85\u65f6 3 \u6b21\u5c06\u76f4\u63a5\u5224\u8d1f\u3002`,
          timeoutWarningAction: "\u7ee7\u7eed\u5bf9\u5c40",
          timeoutWarningClose: "\u5173\u95ed\u8d85\u65f6\u63d0\u9192",
          turns: "\u5df2\u5b8c\u6210\u56de\u5408\u6570",
          turnWhite: "\u5f53\u524d\u8f6e\u5230\u767d\u65b9",
          turnBlack: "\u5f53\u524d\u8f6e\u5230\u9ed1\u65b9",
          waitBack: "\u7b49\u5f85\u8fd4\u56de\u5927\u5385",
          rules: "\u623f\u95f4\u8bf4\u660e",
          roomRules: "\u623f\u95f4\u6700\u591a\u4e24\u4eba\uff0c\u4e0d\u5141\u8bb8\u65c1\u89c2\u3002\u82e5\u4e00\u65b9\u4e3b\u52a8\u79bb\u5f00\u6216\u957f\u65f6\u95f4\u5931\u8054\uff0c\u53e6\u4e00\u65b9\u76f4\u63a5\u83b7\u80dc\u3002\u6bcf\u56de\u5408\u9650\u65f6 60 \u79d2\uff0c\u8fde\u7eed\u8d85\u65f6 3 \u6b21\u5224\u8d1f\u3002",
          moves: "\u7740\u6cd5\u8bb0\u5f55",
          movesEmpty: "\u5bf9\u5c40\u5f00\u59cb\u540e\uff0c\u8fd9\u91cc\u4f1a\u5b9e\u65f6\u540c\u6b65\u7740\u6cd5\u3002",
          lobby: "\u771f\u4eba\u5bf9\u6218\u5927\u5385",
          onlineCount: (count: number) => `\u5728\u7ebf\u6d3b\u8dc3 ${count}`,
          openRooms: (count: number) => `\u5f53\u524d\u5f00\u653e\u623f\u95f4 ${count}`,
          create: "\u81ea\u4e3b\u5f00\u623f",
          openRoomsLabel: "\u5f00\u653e\u623f\u95f4",
          openRoomsCopy: "\u9009\u62e9\u4e00\u4e2a\u7b49\u5f85\u4e2d\u7684\u623f\u95f4\u5373\u53ef\u8fdb\u5165\u5bf9\u6218\u3002",
          noRooms: "\u76ee\u524d\u6ca1\u6709\u7b49\u5f85\u4e2d\u7684\u623f\u95f4\uff0c\u4f60\u53ef\u4ee5\u5148\u521b\u5efa\u4e00\u4e2a\u3002",
          roomMeta: (host: string, createdAt: string) => `\u623f\u4e3b\uff1a${host} \u00b7 \u521b\u5efa\u4e8e ${createdAt}`,
          hostOnline: "\u623f\u4e3b\u5728\u7ebf",
          hostOffline: "\u623f\u4e3b\u79bb\u7ebf",
          join: "\u52a0\u5165\u623f\u95f4",
          lobbyTheme: "\u8fdb\u5165\u623f\u95f4\u540e\u4f1a\u6cbf\u7528\u5f53\u524d\u68cb\u76d8\u4e3b\u9898\u3002",
          lobbyRulesTitle: "\u5927\u5385\u89c4\u5219",
          lobbyRules: "\u8fdb\u5165\u623f\u95f4\u540e\u7acb\u5373\u8fdb\u5165\u53cc\u4eba\u540c\u6b65\u5bf9\u5c40\u3002\u79bb\u5f00\u6216\u6389\u7ebf\u4f1a\u76f4\u63a5\u5224\u8d1f\uff1b\u6bcf\u56de\u5408\u9650\u65f6 60 \u79d2\uff0c\u8fde\u7eed\u8d85\u65f6 3 \u6b21\u4e5f\u4f1a\u5224\u8d1f\u3002",
          working: "\u5904\u7406\u4e2d...",
        }
      : {
          initBanner: "Create or join a room after signing in. Disconnecting or leaving counts as a loss.",
          failed: { request: "Request failed.", sync: "Live match sync failed.", logout: "Sign-out failed.", create: "Unable to create the room.", join: "Unable to join the room.", leave: "Unable to leave the room.", move: "Move failed." },
          createDone: "Room created. Waiting for another player.",
          joinDone: "Joined the room. The match has started.",
          leaveDone: "You left the live match room.",
          badge: "Live PvP",
          title: "Live chess rooms",
          desc: "Create an open room or join another player's waiting room. Rooms are private to two players with no spectators.",
          idle: "Create or join a room to start live play.",
          waitingHost: "Room created. Waiting for another player.",
          waitingGuest: "Waiting for the host to begin the game.",
          win: "Game over. You won this live match.",
          lose: "Game over. Your opponent won this live match.",
          draw: "Game over. The match ended in a draw.",
          yourTurn: "Your move.",
          otherTurn: "Waiting for your opponent's move.",
          resultWinTitle: "Victory confirmed",
          resultWin: "You won this live match.",
          resultForfeit: "Your opponent left the room. You win by forfeit.",
          resultLoseTitle: "Match lost",
          resultLose: "This match is over. Return to the lobby to host again or join another room.",
          resultDrawTitle: "Draw",
          resultDraw: "Neither side broke through. The match ended in a draw.",
          resultDetail: "The match has ended.",
          roomStatus: "Room status",
          roomLabel: (id: string) => `Room ${id}`,
          youWhite: "You play White",
          youBlack: "You play Black",
          white: "White",
          black: "Black",
          online: "Online",
          left: "Left",
          waiting: "Waiting",
          back: "Back to lobby",
          leave: "Leave room",
          roomTheme: "The room board shares the same theme as practice.",
          info: "Match info",
          turnClock: "Turn clock",
          clockPaused: "Waiting to start",
          timeoutStrikes: "Timeout strikes",
          yourStrikes: (count: number, max: number) => `You: ${count}/${max}`,
          opponentStrikes: (count: number, max: number) => `Opponent: ${count}/${max}`,
          timeoutWarningBadge: "Turn alert",
          timeoutWarningTitle: "Time expired",
          timeoutWarningBody: (strike: number, max: number) => `This turn now counts as timeout ${strike}/${max}.`,
          timeoutWarningDetail: (seconds: number) => `The server restarted your ${seconds}-second turn clock. Make your move before a third consecutive timeout ends the match.`,
          timeoutWarningAction: "Continue match",
          timeoutWarningClose: "Close timeout warning",
          turns: "Completed turns",
          turnWhite: "White to move",
          turnBlack: "Black to move",
          waitBack: "Waiting to return to the lobby",
          rules: "Room rules",
          roomRules: "Rooms are limited to two players with no spectators. If one player leaves or stays disconnected too long, the other wins immediately. Each turn is 60 seconds, and three consecutive timeouts count as a loss.",
          moves: "Move history",
          movesEmpty: "Moves will sync here once the match starts.",
          lobby: "Live match lobby",
          onlineCount: (count: number) => `Online now ${count}`,
          openRooms: (count: number) => `Open rooms ${count}`,
          create: "Host room",
          openRoomsLabel: "Open rooms",
          openRoomsCopy: "Join any waiting room to start a live match.",
          noRooms: "There are no waiting rooms right now. You can create one and wait for another player.",
          roomMeta: (host: string, createdAt: string) => `Host: ${host} \u00b7 Created ${createdAt}`,
          hostOnline: "Host online",
          hostOffline: "Host offline",
          join: "Join room",
          lobbyTheme: "Your current board theme carries into the room.",
          lobbyRulesTitle: "Lobby rules",
          lobbyRules: "Entering a room starts a live two-player sync match. Leaving or disconnecting counts as a loss, and three consecutive 60-second timeouts also end the match.",
          working: "Working...",
        };

  const user = initialUser;
  const [boardTheme, setBoardTheme] = useState<BoardTheme>(defaultBoardTheme);
  const [banner, setBanner] = useState<BannerState>(null);
  const [onlineCount, setOnlineCount] = useState(0);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [room, setRoom] = useState<RoomClient | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [legalTargets, setLegalTargets] = useState<string[]>([]);
  const [actionPending, setActionPending] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const [resultState, setResultState] = useState<ResultState>({ open: false, tone: "draw", title: "", message: "", detail: "", roomId: null });
  const [timeoutWarning, setTimeoutWarning] = useState<TimeoutWarningState>(null);
  const [clockNowMs, setClockNowMs] = useState(() => Date.now());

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

  useEffect(() => {
    setClockNowMs(Date.now());

    if (!room?.turnExpiresAt || room.status !== "playing") {
      return;
    }

    const intervalId = window.setInterval(() => {
      setClockNowMs(Date.now());
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [room?.status, room?.turnExpiresAt]);

  function getStatusText(nextRoom: RoomClient | null) {
    if (!nextRoom) return copy.idle;
    if (nextRoom.status === "waiting") return nextRoom.isHost ? copy.waitingHost : copy.waitingGuest;
    if (nextRoom.status === "finished") {
      if (nextRoom.winnerId === user.id) return copy.win;
      if (nextRoom.winnerId) return copy.lose;
      return copy.draw;
    }
    return nextRoom.isYourTurn ? copy.yourTurn : copy.otherTurn;
  }

  function buildResult(nextRoom: RoomClient): ResultState {
    if (nextRoom.winnerId === user.id) {
      return {
        open: true,
        tone: "success",
        title: copy.resultWinTitle,
        message: nextRoom.endReason?.includes("\u79bb\u5f00\u623f\u95f4") ? copy.resultForfeit : copy.resultWin,
        detail: nextRoom.endReason || copy.resultDetail,
        roomId: nextRoom.id,
      };
    }
    if (nextRoom.winnerId) {
      return {
        open: true,
        tone: "error",
        title: copy.resultLoseTitle,
        message: copy.resultLose,
        detail: nextRoom.endReason || copy.resultDetail,
        roomId: nextRoom.id,
      };
    }
    return { open: true, tone: "draw", title: copy.resultDrawTitle, message: copy.resultDraw, detail: nextRoom.endReason || copy.resultDetail, roomId: nextRoom.id };
  }

  function syncRoom(nextRoom: RoomClient | null) {
    const previousRoom = previousRoomRef.current;
    const roomChanged = previousRoom?.id !== nextRoom?.id;
    const shouldResetSelection =
      !nextRoom ||
      !previousRoom ||
      roomChanged ||
      previousRoom.status !== nextRoom.status ||
      previousRoom.fen !== nextRoom.fen ||
      previousRoom.currentTurn !== nextRoom.currentTurn ||
      previousRoom.viewerColor !== nextRoom.viewerColor;

    previousRoomRef.current = nextRoom;
    roomIdRef.current = nextRoom?.id ?? null;
    setRoom(nextRoom);
    setSelectedSquare((current) => (shouldResetSelection ? null : current));
    setLegalTargets((current) => (shouldResetSelection ? [] : current));

    if (roomChanged) {
      seenTimeoutEventRef.current = nextRoom?.lastTimeoutEvent?.id ?? null;
    }

    if (roomChanged || !nextRoom || nextRoom.status !== "playing") {
      setTimeoutWarning(null);
    }

    if (nextRoom?.status === "finished" && previousRoom?.status !== "finished") {
      setResultState(buildResult(nextRoom));
      setBanner({ tone: nextRoom.winnerId === user.id ? "success" : nextRoom.winnerId ? "error" : "info", text: nextRoom.endReason || getStatusText(nextRoom) });
    }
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

  async function loadLobby() {
    const payload = await fetchJson<{ onlineCount: number; rooms: RoomSummary[]; currentRoom: RoomClient | null }>("/api/pvp/rooms");
    setOnlineCount(payload.onlineCount);
    setRooms(payload.rooms);
    syncRoom(payload.currentRoom);
  }

  async function refreshRoom(roomId: string) {
    const payload = await fetchJson<{ room: RoomClient | null; onlineCount: number }>(`/api/pvp/rooms/${roomId}`);
    setOnlineCount(payload.onlineCount);
    syncRoom(payload.room);
  }

  useEffect(() => {
    let active = true;
    let timeoutId: number | null = null;

    async function poll() {
      try {
        if (roomIdRef.current) await refreshRoom(roomIdRef.current);
        else await loadLobby();
      } catch (error) {
        if (!active) return;
        const message = error instanceof Error ? error.message : copy.failed.sync;
        setBanner({ tone: "error", text: message });
        if (message.includes("\u623f\u95f4\u4e0d\u5b58\u5728") || message.includes("\u4e0d\u5141\u8bb8\u65c1\u89c2")) {
          syncRoom(null);
          void loadLobby().catch(() => {});
        }
      } finally {
        if (active) timeoutId = window.setTimeout(poll, roomIdRef.current ? 1800 : 3600);
      }
    }

    void poll();
    return () => {
      active = false;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id, locale]);

  const timeoutEventId = room?.lastTimeoutEvent?.id ?? null;
  const timeoutEventPlayerId = room?.lastTimeoutEvent?.playerId ?? null;
  const timeoutEventStrike = room?.lastTimeoutEvent?.strike ?? null;

  useEffect(() => {
    if (!room || timeoutEventId === null || timeoutEventPlayerId === null || timeoutEventStrike === null || room.status !== "playing") {
      return;
    }

    if (seenTimeoutEventRef.current === timeoutEventId) {
      return;
    }

    seenTimeoutEventRef.current = timeoutEventId;

    if (timeoutEventPlayerId === user.id) {
      setBanner({
        tone: "error",
        text:
          locale === "zh"
            ? `你已超时，当前记为 ${timeoutEventStrike}/${room.maxTimeoutStrikes} 次。请在新的 ${room.turnSeconds} 秒内完成落子。`
            : `You ran out of time. Strike ${timeoutEventStrike}/${room.maxTimeoutStrikes}. Move within the new ${room.turnSeconds}-second window.`,
      });

      if (timeoutEventStrike < room.maxTimeoutStrikes) {
        setTimeoutWarning({ eventId: timeoutEventId, strike: timeoutEventStrike });
      }

      return;
    }

    setBanner({
      tone: "info",
      text:
        locale === "zh"
          ? `对手超时，当前已记为 ${timeoutEventStrike}/${room.maxTimeoutStrikes} 次。`
          : `Your opponent timed out. They are now at ${timeoutEventStrike}/${room.maxTimeoutStrikes} strikes.`,
    });
  }, [locale, room, timeoutEventId, timeoutEventPlayerId, timeoutEventStrike, user.id]);

  useEffect(() => {
    function handlePageHide() {
      if (!roomIdRef.current) return;
      void fetch(`/api/pvp/rooms/${roomIdRef.current}/leave`, { method: "POST", keepalive: true }).catch(() => {});
    }
    window.addEventListener("pagehide", handlePageHide);
    return () => window.removeEventListener("pagehide", handlePageHide);
  }, []);

  async function handleLogout() {
    setLogoutPending(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      const payload = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) throw new Error(payload.message || copy.failed.logout);
      router.replace("/");
    } catch (error) {
      setBanner({ tone: "error", text: error instanceof Error ? error.message : copy.failed.logout });
    } finally {
      setLogoutPending(false);
    }
  }

  async function handleCreateRoom() {
    setActionPending(true);
    try {
      const payload = await fetchJson<{ room: RoomClient | null }>("/api/pvp/rooms", { method: "POST", body: JSON.stringify({}) });
      setRooms([]);
      syncRoom(payload.room);
      setBanner({ tone: "success", text: copy.createDone });
    } catch (error) {
      setBanner({ tone: "error", text: error instanceof Error ? error.message : copy.failed.create });
    } finally {
      setActionPending(false);
    }
  }

  async function handleJoinRoom(roomId: string) {
    setActionPending(true);
    try {
      const payload = await fetchJson<{ room: RoomClient | null; onlineCount: number }>(`/api/pvp/rooms/${roomId}/join`, { method: "POST", body: JSON.stringify({}) });
      setOnlineCount(payload.onlineCount);
      setRooms([]);
      syncRoom(payload.room);
      setBanner({ tone: "success", text: copy.joinDone });
    } catch (error) {
      setBanner({ tone: "error", text: error instanceof Error ? error.message : copy.failed.join });
    } finally {
      setActionPending(false);
    }
  }

  async function handleLeaveRoom(silent = false) {
    if (!roomIdRef.current) return;
    setActionPending(true);
    try {
      const payload = await fetchJson<{ ok: boolean; lobby: { onlineCount: number; rooms: RoomSummary[]; currentRoom: RoomClient | null } }>(`/api/pvp/rooms/${roomIdRef.current}/leave`, { method: "POST", body: JSON.stringify({}) });
      setOnlineCount(payload.lobby.onlineCount);
      setRooms(payload.lobby.rooms);
      syncRoom(payload.lobby.currentRoom);
      setResultState((current) => ({ ...current, open: false }));
      if (!silent) setBanner({ tone: "info", text: copy.leaveDone });
    } catch (error) {
      setBanner({ tone: "error", text: error instanceof Error ? error.message : copy.failed.leave });
    } finally {
      setActionPending(false);
    }
  }

  function handleSquareClick(square: string) {
    if (!room || room.status !== "playing" || !room.isYourTurn || actionPending) return;

    const game = new Chess(room.fen);
    const yourColor = room.viewerColor === "white" ? "w" : "b";
    const clickedPiece = game.get(square as Square);

    if (!selectedSquare) {
      if (clickedPiece?.color === yourColor) {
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

    if (clickedPiece?.color === yourColor) {
      setSelectedSquare(square);
      setLegalTargets(game.moves({ square: square as Square, verbose: true }).map((move) => move.to));
      return;
    }

    const move = game.move({ from: selectedSquare as Square, to: square as Square, promotion: "q" });
    if (!move) return;

    setActionPending(true);
    void fetchJson<{ room: RoomClient | null; onlineCount: number }>(`/api/pvp/rooms/${room.id}/move`, {
      method: "POST",
      body: JSON.stringify({ from: move.from, to: move.to, promotion: move.promotion }),
    })
      .then((payload) => {
        setOnlineCount(payload.onlineCount);
        syncRoom(payload.room);
      })
      .catch((error) => {
        setBanner({ tone: "error", text: error instanceof Error ? error.message : copy.failed.move });
      })
      .finally(() => {
        setActionPending(false);
      });
  }

  const movePairs = room ? buildMovePairs(room.moves) : [];
  const turnExpiresAtMs = room?.turnExpiresAt ? new Date(room.turnExpiresAt).getTime() : null;
  const remainingTurnSeconds =
    room?.status === "playing" && turnExpiresAtMs !== null
      ? Math.max(0, Math.ceil((turnExpiresAtMs - clockNowMs) / 1000))
      : null;
  const timerText = remainingTurnSeconds === null ? copy.clockPaused : formatCountdownValue(remainingTurnSeconds);
  const timerToneClass =
    remainingTurnSeconds !== null && remainingTurnSeconds <= 10
      ? "text-amber-200"
      : room?.isYourTurn
        ? "text-sky-100"
        : "text-white";
  const roomDisabled = actionPending || !room || room.status !== "playing" || !room.isYourTurn;

  return (
    <>
      <main className="mx-auto flex min-h-screen w-full max-w-[1600px] flex-col px-4 py-5 sm:px-6 lg:px-8">
        <SiteHeader activePage="versus" user={user} pendingAction={logoutPending} onLogout={() => void handleLogout()} />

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

            {banner ? (
              <div className={["rounded-[1.5rem] border px-4 py-3 text-sm leading-6", getBannerClasses(banner.tone)].join(" ")}>
                {banner.text}
              </div>
            ) : null}

            {room ? (
              <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.75rem] border border-white/10 bg-white/6 p-4">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.26em] text-sky-200/70">{copy.roomStatus}</p>
                      <p className="mt-2 text-lg font-semibold text-white">{getStatusText(room)}</p>
                    </div>
                    <div className="text-right text-sm text-slate-300">
                      <p>{copy.roomLabel(room.id)}</p>
                      <p>{room.viewerColor === "white" ? copy.youWhite : copy.youBlack}</p>
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className={["rounded-[1.5rem] border bg-white/6 p-4", room.viewerColor === "white" ? "border-sky-400/30" : "border-white/10"].join(" ")}>
                      <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">{copy.white}</p>
                      <p className="mt-2 text-xl font-semibold text-white">{room.white.nickname}</p>
                      <p className="mt-1 text-sm text-slate-300">{room.white.connected ? copy.online : copy.left}</p>
                    </div>
                    <div className={["rounded-[1.5rem] border bg-white/6 p-4", room.viewerColor === "black" ? "border-sky-400/30" : "border-white/10"].join(" ")}>
                      <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">{copy.black}</p>
                      <p className="mt-2 text-xl font-semibold text-white">{room.black?.nickname ?? copy.waiting}</p>
                      <p className="mt-1 text-sm text-slate-300">{room.black ? (room.black.connected ? copy.online : copy.left) : copy.waiting}</p>
                    </div>
                  </div>

                  <div className="mx-auto w-full max-w-[960px]">
                    <Chessboard fen={room.fen} selectedSquare={selectedSquare} legalTargets={legalTargets} disabled={roomDisabled} onSquareClick={handleSquareClick} theme={boardTheme} />
                  </div>

                  <div className="flex flex-wrap justify-end gap-3">
                    <button type="button" onClick={() => void handleLeaveRoom()} disabled={actionPending} className="inline-flex min-h-14 items-center justify-center rounded-[1.4rem] border border-white/12 bg-white/6 px-5 text-sm font-semibold text-slate-100 transition hover:border-white/20 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45">
                      {room.status === "finished" ? copy.back : copy.leave}
                    </button>
                  </div>
                </div>

                <aside className="space-y-4">
                  <BoardThemeSelector theme={boardTheme} onChange={setBoardTheme} copy={copy.roomTheme} />
                  <div className="rounded-[1.75rem] border border-white/10 bg-white/6 p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">{copy.info}</p>
                        <p className="mt-2 text-2xl font-semibold text-white">{movePairs.length}</p>
                        <p className="text-sm text-slate-300">{copy.turns}</p>
                      </div>
                      <div className="text-right text-sm text-slate-300">
                        <p>{room.currentTurn === "white" ? copy.turnWhite : copy.turnBlack}</p>
                        <p>{room.isYourTurn ? copy.yourTurn : room.status === "playing" ? copy.otherTurn : copy.waitBack}</p>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-[1.75rem] border border-white/10 bg-white/6 p-4">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">{copy.turnClock}</p>
                        <p className={["mt-2 text-4xl font-semibold tracking-tight tabular-nums", timerToneClass].join(" ")}>{timerText}</p>
                        <p className="mt-1 text-sm text-slate-300">{room.currentTurn === "white" ? copy.turnWhite : copy.turnBlack}</p>
                      </div>
                      <div className="min-w-[156px] text-right">
                        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">{copy.timeoutStrikes}</p>
                        <div className="mt-3 grid gap-2 text-sm">
                          <span className={["rounded-full border px-3 py-1.5", room.yourTimeoutStrikes > 0 ? "border-amber-300/30 bg-amber-400/10 text-amber-100" : "border-white/10 bg-white/6 text-slate-200"].join(" ")}>
                            {copy.yourStrikes(room.yourTimeoutStrikes, room.maxTimeoutStrikes)}
                          </span>
                          <span className={["rounded-full border px-3 py-1.5", room.opponentTimeoutStrikes > 0 ? "border-sky-300/30 bg-sky-400/10 text-sky-100" : "border-white/10 bg-white/6 text-slate-200"].join(" ")}>
                            {copy.opponentStrikes(room.opponentTimeoutStrikes, room.maxTimeoutStrikes)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-[1.75rem] border border-white/10 bg-white/6 p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">{copy.rules}</p>
                    <p className="mt-2 text-sm leading-6 text-slate-300">{copy.roomRules}</p>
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
            ) : (
              <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
                <div className="space-y-4">
                  <div className="rounded-[1.75rem] border border-white/10 bg-white/6 p-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">{copy.lobby}</p>
                        <p className="mt-2 text-2xl font-semibold text-white">{copy.onlineCount(onlineCount)}</p>
                        <p className="mt-1 text-sm text-slate-300">{copy.openRooms(rooms.length)}</p>
                      </div>
                      <button type="button" onClick={() => void handleCreateRoom()} disabled={actionPending} className="inline-flex h-12 items-center justify-center rounded-full bg-gradient-to-r from-sky-500 via-cyan-400 to-indigo-500 px-5 text-sm font-semibold text-white shadow-[0_12px_36px_rgba(56,189,248,0.28)] transition hover:scale-[1.01] disabled:cursor-not-allowed disabled:opacity-60">
                        {actionPending ? copy.working : copy.create}
                      </button>
                    </div>
                  </div>

                  <div className="rounded-[1.75rem] border border-white/10 bg-white/6 p-5">
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">{copy.openRoomsLabel}</p>
                    <p className="mt-2 text-sm leading-6 text-slate-300">{copy.openRoomsCopy}</p>
                    <div className="mt-4 space-y-3">
                      {rooms.length === 0 ? (
                        <div className="rounded-[1.4rem] border border-dashed border-white/10 bg-slate-950/30 px-5 py-10 text-center text-sm text-slate-400">{copy.noRooms}</div>
                      ) : (
                        rooms.map((entry) => (
                          <div key={entry.id} className="flex flex-col gap-4 rounded-[1.4rem] border border-white/10 bg-slate-950/30 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <p className="text-lg font-semibold text-white">{copy.roomLabel(entry.id)}</p>
                              <p className="mt-1 text-sm text-slate-300">{copy.roomMeta(entry.hostNickname, formatRoomTime(entry.createdAt, locale))}</p>
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                              <span className={["inline-flex rounded-full border px-3 py-1 text-xs font-semibold", entry.hostConnected ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-200" : "border-white/12 bg-white/6 text-slate-300"].join(" ")}>
                                {entry.hostConnected ? copy.hostOnline : copy.hostOffline}
                              </span>
                              <button type="button" onClick={() => void handleJoinRoom(entry.id)} disabled={actionPending} className="inline-flex h-11 items-center justify-center rounded-full border border-white/12 bg-white/6 px-5 text-sm font-semibold text-slate-100 transition hover:border-white/20 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60">
                                {copy.join}
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                <aside className="space-y-4">
                  <BoardThemeSelector theme={boardTheme} onChange={setBoardTheme} copy={copy.lobbyTheme} />
                  <div className="rounded-[1.75rem] border border-white/10 bg-white/6 p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">{copy.lobbyRulesTitle}</p>
                    <p className="mt-2 text-sm leading-6 text-slate-300">{copy.lobbyRules}</p>
                  </div>
                </aside>
              </div>
            )}
          </div>
        </section>
      </main>

      {timeoutWarning && room ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/82 p-4 backdrop-blur-md">
          <div className="absolute inset-0" aria-hidden="true" onClick={() => setTimeoutWarning(null)} />
          <div
            key={timeoutWarning.eventId}
            className="relative z-10 w-full max-w-md overflow-hidden rounded-[2rem] border border-amber-300/20 bg-slate-950/94 p-6 shadow-[0_30px_120px_rgba(15,23,42,0.55)]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="timeout-warning-title"
          >
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-amber-300/70 to-transparent" />
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-amber-200/80">{copy.timeoutWarningBadge}</p>
                <h2 id="timeout-warning-title" className="mt-3 text-2xl font-semibold text-white">
                  {copy.timeoutWarningTitle}
                </h2>
                <p className="mt-2 text-sm leading-6 text-slate-300">
                  {copy.timeoutWarningBody(timeoutWarning.strike, room.maxTimeoutStrikes)}
                </p>
              </div>
              <button type="button" className="icon-button" onClick={() => setTimeoutWarning(null)} aria-label={copy.timeoutWarningClose}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6 6 18 18M18 6 6 18" />
                </svg>
              </button>
            </div>
            <div className="mt-6 flex items-start gap-4 rounded-[1.5rem] border border-amber-300/14 bg-amber-400/8 p-4">
              <div className="flex h-14 w-14 flex-none items-center justify-center rounded-[1.1rem] border border-amber-300/20 bg-amber-400/10 text-amber-200">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 8v5" />
                  <path d="M12 16h.01" />
                  <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.72 3h16.92a2 2 0 0 0 1.72-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
                </svg>
              </div>
              <p className="text-base leading-7 text-white">{copy.timeoutWarningDetail(room.turnSeconds)}</p>
            </div>
            <button
              type="button"
              onClick={() => setTimeoutWarning(null)}
              className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-[1.2rem] bg-gradient-to-r from-amber-400 via-orange-400 to-rose-400 px-5 text-sm font-semibold text-slate-950 shadow-[0_12px_36px_rgba(251,191,36,0.28)] transition hover:scale-[1.01]"
            >
              {copy.timeoutWarningAction}
            </button>
          </div>
        </div>
      ) : null}

      <PvpResultModal
        open={resultState.open}
        tone={resultState.tone}
        title={resultState.title}
        message={resultState.message}
        detail={resultState.detail}
        roomId={resultState.roomId}
        pending={actionPending}
        onClose={() => setResultState((current) => ({ ...current, open: false }))}
        onPrimaryAction={() => void handleLeaveRoom(true)}
      />
    </>
  );
}
