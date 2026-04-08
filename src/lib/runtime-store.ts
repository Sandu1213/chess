import { readLockedJsonFile, updateLockedJsonFile } from "./data-files";

export type PracticeSessionRecord = {
  id: string;
  difficulty: "easy" | "medium" | "hard";
  fen: string;
  moves: string[];
  snapshots: string[];
  createdAt: string;
  updatedAt: string;
  lastSeenAt: number;
  ownerId: string | null;
  rewarded: boolean;
};

export type OnlineUserRecord = {
  userId: string;
  lastSeenAt: number;
};

export type RoomPlayerRecord = {
  id: string;
  nickname: string;
  joinedAt: string;
  lastSeenAt: number;
  active: boolean;
};

export type RoomTimeoutEventRecord = {
  id: number;
  playerId: string;
  strike: number;
};

export type RoomStateRecord = {
  id: string;
  hostId: string;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
  status: "waiting" | "playing" | "finished";
  winnerId: string | null;
  endReason: string | null;
  white: RoomPlayerRecord;
  black: RoomPlayerRecord | null;
  fen: string;
  moves: string[];
  turnExpiresAtMs: number | null;
  timeoutStrikes: {
    white: number;
    black: number;
  };
  lastTimeoutEvent: RoomTimeoutEventRecord | null;
};

export type RateLimitBucketRecord = {
  bucketKey: string;
  count: number;
  resetAt: number;
};

export type RuntimeState = {
  practiceSessions: PracticeSessionRecord[];
  onlineUsers: OnlineUserRecord[];
  rooms: RoomStateRecord[];
  timeoutEventSeq: number;
  rateLimitBuckets: RateLimitBucketRecord[];
};

function emptyRuntimeState(): RuntimeState {
  return {
    practiceSessions: [],
    onlineUsers: [],
    rooms: [],
    timeoutEventSeq: 0,
    rateLimitBuckets: [],
  };
}

function requireObject(value: unknown, message: string) {
  if (!value || typeof value !== "object") {
    throw new Error(message);
  }

  return value as Record<string, unknown>;
}

function requireString(value: unknown, message: string) {
  if (typeof value !== "string") {
    throw new Error(message);
  }

  return value;
}

function requireNumber(value: unknown, message: string) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    throw new Error(message);
  }

  return value;
}

function requireBoolean(value: unknown, message: string) {
  if (typeof value !== "boolean") {
    throw new Error(message);
  }

  return value;
}

function parseRoomPlayerRecord(value: unknown): RoomPlayerRecord {
  const record = requireObject(value, "Invalid runtime room player");

  return {
    id: requireString(record.id, "Invalid runtime room player"),
    nickname: requireString(record.nickname, "Invalid runtime room player"),
    joinedAt: requireString(record.joinedAt, "Invalid runtime room player"),
    lastSeenAt: requireNumber(record.lastSeenAt, "Invalid runtime room player"),
    active: requireBoolean(record.active, "Invalid runtime room player"),
  };
}

function parsePracticeSessionRecord(value: unknown): PracticeSessionRecord {
  const record = requireObject(value, "Invalid runtime practice session");

  return {
    id: requireString(record.id, "Invalid runtime practice session"),
    difficulty: requireString(record.difficulty, "Invalid runtime practice session") as
      | "easy"
      | "medium"
      | "hard",
    fen: requireString(record.fen, "Invalid runtime practice session"),
    moves: Array.isArray(record.moves)
      ? record.moves.map((entry) => requireString(entry, "Invalid runtime practice session"))
      : [],
    snapshots: Array.isArray(record.snapshots)
      ? record.snapshots.map((entry) => requireString(entry, "Invalid runtime practice session"))
      : [],
    createdAt: requireString(record.createdAt, "Invalid runtime practice session"),
    updatedAt: requireString(record.updatedAt, "Invalid runtime practice session"),
    lastSeenAt: requireNumber(record.lastSeenAt, "Invalid runtime practice session"),
    ownerId:
      record.ownerId === null ? null : requireString(record.ownerId, "Invalid runtime practice session"),
    rewarded: requireBoolean(record.rewarded, "Invalid runtime practice session"),
  };
}

function parseOnlineUserRecord(value: unknown): OnlineUserRecord {
  const record = requireObject(value, "Invalid runtime online user");

  return {
    userId: requireString(record.userId, "Invalid runtime online user"),
    lastSeenAt: requireNumber(record.lastSeenAt, "Invalid runtime online user"),
  };
}

function parseRoomTimeoutEventRecord(value: unknown): RoomTimeoutEventRecord {
  const record = requireObject(value, "Invalid runtime timeout event");

  return {
    id: requireNumber(record.id, "Invalid runtime timeout event"),
    playerId: requireString(record.playerId, "Invalid runtime timeout event"),
    strike: requireNumber(record.strike, "Invalid runtime timeout event"),
  };
}

function parseRoomStateRecord(value: unknown): RoomStateRecord {
  const record = requireObject(value, "Invalid runtime room");
  const timeoutStrikes = requireObject(record.timeoutStrikes, "Invalid runtime room");

  return {
    id: requireString(record.id, "Invalid runtime room"),
    hostId: requireString(record.hostId, "Invalid runtime room"),
    createdAt: requireString(record.createdAt, "Invalid runtime room"),
    updatedAt: requireString(record.updatedAt, "Invalid runtime room"),
    finishedAt: record.finishedAt === null ? null : requireString(record.finishedAt, "Invalid runtime room"),
    status: requireString(record.status, "Invalid runtime room") as "waiting" | "playing" | "finished",
    winnerId: record.winnerId === null ? null : requireString(record.winnerId, "Invalid runtime room"),
    endReason: record.endReason === null ? null : requireString(record.endReason, "Invalid runtime room"),
    white: parseRoomPlayerRecord(record.white),
    black: record.black === null ? null : parseRoomPlayerRecord(record.black),
    fen: requireString(record.fen, "Invalid runtime room"),
    moves: Array.isArray(record.moves)
      ? record.moves.map((entry) => requireString(entry, "Invalid runtime room"))
      : [],
    turnExpiresAtMs:
      record.turnExpiresAtMs === null
        ? null
        : requireNumber(record.turnExpiresAtMs, "Invalid runtime room"),
    timeoutStrikes: {
      white: requireNumber(timeoutStrikes.white, "Invalid runtime room"),
      black: requireNumber(timeoutStrikes.black, "Invalid runtime room"),
    },
    lastTimeoutEvent:
      record.lastTimeoutEvent === null ? null : parseRoomTimeoutEventRecord(record.lastTimeoutEvent),
  };
}

function parseRateLimitBucketRecord(value: unknown): RateLimitBucketRecord {
  const record = requireObject(value, "Invalid runtime rate limit bucket");

  return {
    bucketKey: requireString(record.bucketKey, "Invalid runtime rate limit bucket"),
    count: requireNumber(record.count, "Invalid runtime rate limit bucket"),
    resetAt: requireNumber(record.resetAt, "Invalid runtime rate limit bucket"),
  };
}

function assertRuntimeState(value: unknown): RuntimeState {
  const record = requireObject(value, "Invalid runtime structure");

  return {
    practiceSessions: Array.isArray(record.practiceSessions)
      ? record.practiceSessions.map(parsePracticeSessionRecord)
      : [],
    onlineUsers: Array.isArray(record.onlineUsers)
      ? record.onlineUsers.map(parseOnlineUserRecord)
      : [],
    rooms: Array.isArray(record.rooms) ? record.rooms.map(parseRoomStateRecord) : [],
    timeoutEventSeq:
      typeof record.timeoutEventSeq === "number" && !Number.isNaN(record.timeoutEventSeq)
        ? record.timeoutEventSeq
        : 0,
    rateLimitBuckets: Array.isArray(record.rateLimitBuckets)
      ? record.rateLimitBuckets.map(parseRateLimitBucketRecord)
      : [],
  };
}

function getRuntimeOptions() {
  return {
    fileName: "runtime.json",
    emptyValue: emptyRuntimeState,
    validate: assertRuntimeState,
    corruptMessage: "运行时数据文件损坏，无法继续读取。",
  };
}

export function readRuntimeState() {
  return readLockedJsonFile(getRuntimeOptions());
}

export function updateRuntimeState<TResult>(updater: (value: RuntimeState) => TResult) {
  return updateLockedJsonFile(getRuntimeOptions(), updater);
}

export function assertRuntimeHealthy() {
  const runtime = readRuntimeState();
  return {
    practiceSessions: runtime.practiceSessions.length,
    rooms: runtime.rooms.length,
    onlineUsers: runtime.onlineUsers.length,
    rateLimitBuckets: runtime.rateLimitBuckets.length,
  };
}

export function clearRuntimeStateForTests() {
  return updateRuntimeState((state) => {
    state.practiceSessions = [];
    state.onlineUsers = [];
    state.rooms = [];
    state.timeoutEventSeq = 0;
    state.rateLimitBuckets = [];
  });
}

