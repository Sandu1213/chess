import { randomBytes } from "node:crypto";
import { Chess } from "chess.js";
import type { PublicUser } from "./store";
import { updateRuntimeState, type RoomPlayerRecord, type RoomStateRecord, type RuntimeState } from "./runtime-store";

export type RoomSummary = {
  id: string;
  hostNickname: string;
  createdAt: string;
  hostConnected: boolean;
};

export type RoomPlayerClient = {
  id: string;
  nickname: string;
  connected: boolean;
};

export type RoomTimeoutEventClient = {
  id: number;
  playerId: string;
  strike: number;
};

export type RoomClient = {
  id: string;
  status: "waiting" | "playing" | "finished";
  createdAt: string;
  updatedAt: string;
  hostId: string;
  viewerColor: "white" | "black" | null;
  isHost: boolean;
  currentTurn: "white" | "black";
  isYourTurn: boolean;
  fen: string;
  moves: string[];
  white: RoomPlayerClient;
  black: RoomPlayerClient | null;
  winnerId: string | null;
  endReason: string | null;
  turnSeconds: number;
  maxTimeoutStrikes: number;
  turnExpiresAt: string | null;
  yourTimeoutStrikes: number;
  opponentTimeoutStrikes: number;
  lastTimeoutEvent: RoomTimeoutEventClient | null;
};

export type LobbyResponse = {
  onlineCount: number;
  rooms: RoomSummary[];
  currentRoom: RoomClient | null;
};

type PlayerColor = "white" | "black";

const onlineWindowMs = 60_000;
const roomInactivityMs = 25_000;
const finishedRoomTtlMs = 5 * 60_000;
const turnSeconds = 60;
const turnLimitMs = turnSeconds * 1000;
const maxTimeoutStrikes = 3;

function nowIso() {
  return new Date().toISOString();
}

function nowMs() {
  return Date.now();
}

function cleanupOnlineUsers(state: RuntimeState) {
  const cutoff = nowMs() - onlineWindowMs;
  state.onlineUsers = state.onlineUsers.filter((entry) => entry.lastSeenAt >= cutoff);
}

function getOnlineCount(state: RuntimeState) {
  cleanupOnlineUsers(state);
  return state.onlineUsers.length;
}

function removeRoom(state: RuntimeState, roomId: string) {
  state.rooms = state.rooms.filter((room) => room.id !== roomId);
}

function createRoomId(state: RuntimeState) {
  let roomId = randomBytes(3).toString("hex").toUpperCase();

  while (state.rooms.some((room) => room.id === roomId)) {
    roomId = randomBytes(3).toString("hex").toUpperCase();
  }

  return roomId;
}

function createRoomPlayer(user: PublicUser): RoomPlayerRecord {
  return {
    id: user.id,
    nickname: user.nickname,
    joinedAt: nowIso(),
    lastSeenAt: nowMs(),
    active: true,
  };
}

function getRoomPlayers(room: RoomStateRecord) {
  return [room.white, room.black].filter(Boolean) as RoomPlayerRecord[];
}

function getRoomPlayer(room: RoomStateRecord, userId: string) {
  return getRoomPlayers(room).find((player) => player.id === userId) ?? null;
}

function getOpponent(room: RoomStateRecord, userId: string) {
  return getRoomPlayers(room).find((player) => player.id !== userId) ?? null;
}

function createGameFromRoom(room: RoomStateRecord) {
  return new Chess(room.fen);
}

function getCurrentTurnColor(room: RoomStateRecord): PlayerColor {
  return createGameFromRoom(room).turn() === "w" ? "white" : "black";
}

function getPlayerByColor(room: RoomStateRecord, color: PlayerColor) {
  return color === "white" ? room.white : room.black;
}

function resetTurnClock(room: RoomStateRecord) {
  room.turnExpiresAtMs = room.status === "playing" ? nowMs() + turnLimitMs : null;
}

function finishRoom(room: RoomStateRecord, winnerId: string | null, reason: string) {
  if (room.status === "finished") {
    return;
  }

  room.status = "finished";
  room.winnerId = winnerId;
  room.endReason = reason;
  room.finishedAt = nowIso();
  room.updatedAt = nowIso();
  room.turnExpiresAtMs = null;
}

function recordTimeoutStrike(state: RuntimeState, room: RoomStateRecord, color: PlayerColor) {
  const player = getPlayerByColor(room, color);

  if (!player || !player.active) {
    return;
  }

  room.timeoutStrikes[color] += 1;
  room.lastTimeoutEvent = {
    id: ++state.timeoutEventSeq,
    playerId: player.id,
    strike: room.timeoutStrikes[color],
  };
  room.updatedAt = nowIso();

  if (room.timeoutStrikes[color] >= maxTimeoutStrikes) {
    const opponent = color === "white" ? room.black : room.white;
    finishRoom(
      room,
      opponent?.id ?? null,
      `${player.nickname} 连续超时 ${maxTimeoutStrikes} 次，${opponent?.nickname ?? "对手"} 获胜。`,
    );
    return;
  }

  room.turnExpiresAtMs = nowMs() + turnLimitMs;
}

function applyTurnTimeouts(state: RuntimeState, room: RoomStateRecord) {
  if (room.status !== "playing" || room.turnExpiresAtMs === null) {
    return;
  }

  while (room.status === "playing" && room.turnExpiresAtMs !== null && nowMs() >= room.turnExpiresAtMs) {
    const color = getCurrentTurnColor(room);
    const player = getPlayerByColor(room, color);

    if (!player || !player.active) {
      break;
    }

    recordTimeoutStrike(state, room, color);
  }
}

function isRoomPlayerConnected(player: RoomPlayerRecord | null) {
  return Boolean(player && player.active && nowMs() - player.lastSeenAt <= roomInactivityMs);
}

function touchRoomPlayer(room: RoomStateRecord, userId: string) {
  const player = getRoomPlayer(room, userId);

  if (player && player.active) {
    player.lastSeenAt = nowMs();
    room.updatedAt = nowIso();
  }
}

function playerToClient(player: RoomPlayerRecord | null): RoomPlayerClient | null {
  if (!player) {
    return null;
  }

  return {
    id: player.id,
    nickname: player.nickname,
    connected: isRoomPlayerConnected(player),
  };
}

function roomToClient(room: RoomStateRecord, userId: string): RoomClient | null {
  const viewer = getRoomPlayer(room, userId);

  if (!viewer || !viewer.active) {
    return null;
  }

  const viewerColor = room.white.id === userId ? "white" : room.black?.id === userId ? "black" : null;
  const currentTurn = room.status === "waiting" ? "white" : getCurrentTurnColor(room);
  const yourTimeoutStrikes = viewerColor ? room.timeoutStrikes[viewerColor] : 0;
  const opponentColor = viewerColor === "white" ? "black" : "white";

  return {
    id: room.id,
    status: room.status,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    hostId: room.hostId,
    viewerColor,
    isHost: room.hostId === userId,
    currentTurn,
    isYourTurn: room.status === "playing" && currentTurn === viewerColor,
    fen: room.fen,
    moves: [...room.moves],
    white: playerToClient(room.white) as RoomPlayerClient,
    black: playerToClient(room.black),
    winnerId: room.winnerId,
    endReason: room.endReason,
    turnSeconds,
    maxTimeoutStrikes,
    turnExpiresAt:
      room.status === "playing" && room.turnExpiresAtMs ? new Date(room.turnExpiresAtMs).toISOString() : null,
    yourTimeoutStrikes,
    opponentTimeoutStrikes: room.timeoutStrikes[opponentColor],
    lastTimeoutEvent: room.lastTimeoutEvent,
  };
}

function roomSummary(room: RoomStateRecord): RoomSummary {
  return {
    id: room.id,
    hostNickname: room.white.nickname,
    createdAt: room.createdAt,
    hostConnected: isRoomPlayerConnected(room.white),
  };
}

function findVisibleRoomForUser(state: RuntimeState, userId: string) {
  for (const room of state.rooms) {
    const player = getRoomPlayer(room, userId);

    if (player && player.active) {
      return room;
    }
  }

  return null;
}

function findBlockingRoomForUser(state: RuntimeState, userId: string) {
  for (const room of state.rooms) {
    const player = getRoomPlayer(room, userId);

    if (player && player.active && room.status !== "finished") {
      return room;
    }
  }

  return null;
}

function removeRoomIfEmpty(state: RuntimeState, room: RoomStateRecord) {
  if (getRoomPlayers(room).every((player) => !player.active)) {
    removeRoom(state, room.id);
  }
}

function forcePlayerLeaveRoom(
  state: RuntimeState,
  room: RoomStateRecord,
  userId: string,
  reason: string,
) {
  const player = getRoomPlayer(room, userId);

  if (!player || !player.active) {
    return;
  }

  player.active = false;
  room.updatedAt = nowIso();

  if (room.status === "waiting") {
    removeRoom(state, room.id);
    return;
  }

  if (room.status === "playing") {
    const opponent = getOpponent(room, userId);

    if (opponent && opponent.active) {
      finishRoom(room, opponent.id, reason || `${player.nickname} 离开房间，${opponent.nickname} 获胜。`);
    } else {
      removeRoom(state, room.id);
      return;
    }
  }

  removeRoomIfEmpty(state, room);
}

function cleanupRooms(state: RuntimeState) {
  cleanupOnlineUsers(state);
  const now = nowMs();

  for (const room of [...state.rooms]) {
    if (!state.rooms.some((entry) => entry.id === room.id)) {
      continue;
    }

    if (room.status === "waiting") {
      if (!isRoomPlayerConnected(room.white)) {
        removeRoom(state, room.id);
      }
      continue;
    }

    if (room.status === "playing") {
      applyTurnTimeouts(state, room);

      if (!state.rooms.some((entry) => entry.id === room.id) || room.status !== "playing") {
        continue;
      }

      const whiteConnected = isRoomPlayerConnected(room.white);
      const blackConnected = isRoomPlayerConnected(room.black);

      if (!whiteConnected && !blackConnected) {
        removeRoom(state, room.id);
        continue;
      }

      if (!whiteConnected && room.white.active) {
        forcePlayerLeaveRoom(
          state,
          room,
          room.white.id,
          `${room.white.nickname} 离开房间，${room.black?.nickname ?? "对手"} 获胜。`,
        );
      }

      if (state.rooms.some((entry) => entry.id === room.id) && !blackConnected && room.black?.active) {
        forcePlayerLeaveRoom(
          state,
          room,
          room.black.id,
          `${room.black.nickname} 离开房间，${room.white.nickname} 获胜。`,
        );
      }

      continue;
    }

    const finishedAtMs = room.finishedAt ? new Date(room.finishedAt).getTime() : now;

    if (finishedAtMs + finishedRoomTtlMs < now) {
      removeRoom(state, room.id);
      continue;
    }

    removeRoomIfEmpty(state, room);
  }
}

function touchOnlineUser(state: RuntimeState, userId: string) {
  if (!userId) {
    return;
  }

  const current = state.onlineUsers.find((entry) => entry.userId === userId);

  if (current) {
    current.lastSeenAt = nowMs();
    return;
  }

  state.onlineUsers.push({ userId, lastSeenAt: nowMs() });
}

function buildLobbyResponseFromState(state: RuntimeState, userId: string): LobbyResponse {
  cleanupRooms(state);
  touchOnlineUser(state, userId);

  const currentRoom = findVisibleRoomForUser(state, userId);

  if (currentRoom) {
    touchRoomPlayer(currentRoom, userId);
  }

  return {
    onlineCount: getOnlineCount(state),
    rooms: [...state.rooms]
      .filter((room) => room.status === "waiting" && room.white.active && room.white.id !== userId)
      .sort((left, right) => new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime())
      .map(roomSummary),
    currentRoom: currentRoom ? roomToClient(currentRoom, userId) : null,
  };
}

export function touchOnlineUserForTests(userId: string) {
  return updateRuntimeState((state) => {
    touchOnlineUser(state, userId);
  });
}

export function disconnectUser(userId: string) {
  if (!userId) {
    return;
  }

  return updateRuntimeState((state) => {
    state.onlineUsers = state.onlineUsers.filter((entry) => entry.userId !== userId);
    const room = findVisibleRoomForUser(state, userId);

    if (room) {
      const player = getRoomPlayer(room, userId);

      if (player) {
        forcePlayerLeaveRoom(state, room, userId, `${player.nickname} 离开房间，对手获胜。`);
      }
    }
  });
}

export function buildLobbyResponse(userId: string): LobbyResponse {
  return updateRuntimeState((state) => buildLobbyResponseFromState(state, userId));
}

export function createRoomForUser(user: PublicUser) {
  return updateRuntimeState((state) => {
    cleanupRooms(state);
    touchOnlineUser(state, user.id);

    if (findBlockingRoomForUser(state, user.id) || findVisibleRoomForUser(state, user.id)) {
      throw new Error("请先结束或退出当前房间。");
    }

    const game = new Chess();
    const room: RoomStateRecord = {
      id: createRoomId(state),
      hostId: user.id,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      finishedAt: null,
      status: "waiting",
      winnerId: null,
      endReason: null,
      white: createRoomPlayer(user),
      black: null,
      fen: game.fen(),
      moves: [],
      turnExpiresAtMs: null,
      timeoutStrikes: {
        white: 0,
        black: 0,
      },
      lastTimeoutEvent: null,
    };

    state.rooms.push(room);
    return roomToClient(room, user.id);
  });
}

export function getRoomStateForUser(roomId: string, userId: string) {
  return updateRuntimeState((state) => {
    cleanupRooms(state);
    touchOnlineUser(state, userId);

    const room = state.rooms.find((entry) => entry.id === roomId.toUpperCase());

    if (!room) {
      throw new Error("房间不存在或已关闭。");
    }

    const player = getRoomPlayer(room, userId);

    if (!player || !player.active) {
      throw new Error("该房间不允许旁观。");
    }

    touchRoomPlayer(room, userId);
    return {
      room: roomToClient(room, userId),
      onlineCount: getOnlineCount(state),
    };
  });
}

export function joinRoomForUser(roomId: string, user: PublicUser) {
  return updateRuntimeState((state) => {
    cleanupRooms(state);
    touchOnlineUser(state, user.id);

    const room = state.rooms.find((entry) => entry.id === roomId.toUpperCase());

    if (!room) {
      throw new Error("房间不存在或已关闭。");
    }

    if (findBlockingRoomForUser(state, user.id) || findVisibleRoomForUser(state, user.id)) {
      throw new Error("请先结束或退出当前房间。");
    }

    if (room.white.id === user.id) {
      throw new Error("不能加入自己创建的房间。");
    }

    if (room.status !== "waiting" || room.black) {
      throw new Error("该房间无法加入。");
    }

    room.black = createRoomPlayer(user);
    room.status = "playing";
    room.updatedAt = nowIso();
    room.timeoutStrikes.white = 0;
    room.timeoutStrikes.black = 0;
    resetTurnClock(room);

    return {
      room: roomToClient(room, user.id),
      onlineCount: getOnlineCount(state),
    };
  });
}

export function submitRoomMove(
  roomId: string,
  userId: string,
  input: {
    from: string;
    to: string;
    promotion?: string;
  },
) {
  return updateRuntimeState((state) => {
    cleanupRooms(state);
    touchOnlineUser(state, userId);

    const room = state.rooms.find((entry) => entry.id === roomId.toUpperCase());

    if (!room) {
      throw new Error("房间不存在或已关闭。");
    }

    const player = getRoomPlayer(room, userId);

    if (!player || !player.active) {
      throw new Error("你不在这个房间中。");
    }

    if (room.status !== "playing") {
      throw new Error("当前房间不在对战中。");
    }

    touchRoomPlayer(room, userId);

    const game = createGameFromRoom(room);
    const viewerColor = room.white.id === userId ? "white" : "black";
    const currentTurn = game.turn() === "w" ? "white" : "black";

    if (viewerColor !== currentTurn) {
      throw new Error("还没轮到你落子。");
    }

    const move = game.move({
      from: String(input.from || ""),
      to: String(input.to || ""),
      promotion: typeof input.promotion === "string" ? input.promotion : "q",
    });

    if (!move) {
      throw new Error("非法走子。");
    }

    room.fen = game.fen();
    room.moves = [...room.moves, move.san];
    room.timeoutStrikes[viewerColor] = 0;
    room.updatedAt = nowIso();

    if (game.isCheckmate()) {
      const winnerColor = game.turn() === "b" ? "white" : "black";
      const winner = winnerColor === "white" ? room.white : room.black;
      finishRoom(room, winner?.id ?? null, `将死，${winner?.nickname ?? "获胜方"} 获胜。`);
    } else if (game.isDraw()) {
      finishRoom(room, null, "对局以和棋结束。");
    } else {
      resetTurnClock(room);
    }

    return {
      room: roomToClient(room, userId),
      onlineCount: getOnlineCount(state),
    };
  });
}

export function leaveRoomForUser(roomId: string, userId: string) {
  return updateRuntimeState((state) => {
    cleanupRooms(state);
    touchOnlineUser(state, userId);

    const room = state.rooms.find((entry) => entry.id === roomId.toUpperCase());

    if (!room) {
      return {
        ok: true,
        lobby: buildLobbyResponseFromState(state, userId),
      };
    }

    const player = getRoomPlayer(room, userId);

    if (!player || !player.active) {
      return {
        ok: true,
        lobby: buildLobbyResponseFromState(state, userId),
      };
    }

    forcePlayerLeaveRoom(state, room, userId, `${player.nickname} 离开房间，对手获胜。`);

    return {
      ok: true,
      lobby: buildLobbyResponseFromState(state, userId),
    };
  });
}

export function forceRoomTurnExpiryForTests(roomId: string, elapsedMs = turnLimitMs) {
  return updateRuntimeState((state) => {
    const room = state.rooms.find((entry) => entry.id === roomId.toUpperCase());

    if (!room) {
      throw new Error("Room not found for timeout test.");
    }

    room.turnExpiresAtMs = nowMs() - elapsedMs;
  });
}

export function clearPvpStateForTests() {
  return updateRuntimeState((state) => {
    state.onlineUsers = [];
    state.rooms = [];
    state.timeoutEventSeq = 0;
  });
}



