import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { readLockedJsonFile, updateLockedJsonFile, getDataFilePath } from "./data-files";

export type PublicUser = {
  id: string;
  nickname: string;
  score: number;
  registeredIp: string;
  lastIp: string;
  createdAt: string;
  updatedAt: string;
};

export type LeaderboardEntry = {
  id: string;
  nickname: string;
  ip: string;
  score: number;
  updatedAt: string;
};

type UserRecord = {
  id: string;
  nickname: string;
  passwordHash: string;
  passwordSalt: string;
  passwordUpdatedAt: string;
  score: number;
  registeredIp: string;
  lastIp: string;
  createdAt: string;
  updatedAt: string;
};

type SessionRecord = {
  id: string;
  userId: string;
  passwordUpdatedAt: string;
  createdAt: string;
  expiresAt: string;
  lastSeenAt: string;
};

type StoreShape = {
  users: UserRecord[];
  sessions: SessionRecord[];
};

const sessionMaxAgeMs = 30 * 24 * 60 * 60 * 1000;
const sessionTouchWindowMs = 5 * 60 * 1000;

function emptyStore(): StoreShape {
  return { users: [], sessions: [] };
}

function nowIso() {
  return new Date().toISOString();
}

function getStorePath() {
  return getDataFilePath("store.json");
}

function getStoreOptions() {
  return {
    fileName: "store.json",
    emptyValue: emptyStore,
    validate: assertStoreShape,
    corruptMessage: "数据文件损坏，无法继续读取。",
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

function parseUserRecord(value: unknown): UserRecord {
  const record = requireObject(value, "Invalid user record");
  const createdAt = requireString(record.createdAt, "Invalid user record");

  return {
    id: requireString(record.id, "Invalid user record"),
    nickname: requireString(record.nickname, "Invalid user record"),
    passwordHash: requireString(record.passwordHash, "Invalid user record"),
    passwordSalt: requireString(record.passwordSalt, "Invalid user record"),
    passwordUpdatedAt:
      typeof record.passwordUpdatedAt === "string" ? record.passwordUpdatedAt : createdAt,
    score: requireNumber(record.score, "Invalid user record"),
    registeredIp: requireString(record.registeredIp, "Invalid user record"),
    lastIp: requireString(record.lastIp, "Invalid user record"),
    createdAt,
    updatedAt: requireString(record.updatedAt, "Invalid user record"),
  };
}

function parseSessionRecord(value: unknown): SessionRecord {
  const record = requireObject(value, "Invalid session record");

  return {
    id: requireString(record.id, "Invalid session record"),
    userId: requireString(record.userId, "Invalid session record"),
    passwordUpdatedAt: requireString(record.passwordUpdatedAt, "Invalid session record"),
    createdAt: requireString(record.createdAt, "Invalid session record"),
    expiresAt: requireString(record.expiresAt, "Invalid session record"),
    lastSeenAt: requireString(record.lastSeenAt, "Invalid session record"),
  };
}

function assertStoreShape(value: unknown): StoreShape {
  const parsed = requireObject(value, "Invalid store structure");

  if (!Array.isArray(parsed.users)) {
    throw new Error("Invalid store structure");
  }

  const users = parsed.users.map(parseUserRecord);
  const sessions = Array.isArray(parsed.sessions) ? parsed.sessions.map(parseSessionRecord) : [];

  return { users, sessions };
}

function readStore() {
  return readLockedJsonFile(getStoreOptions());
}

function writeStore(store: StoreShape) {
  return updateLockedJsonFile(getStoreOptions(), (currentStore) => {
    currentStore.users = store.users;
    currentStore.sessions = store.sessions;
  });
}

function hashPassword(password: string, salt = randomBytes(16).toString("hex")) {
  const hash = scryptSync(password, salt, 64).toString("hex");
  return { hash, salt };
}

function verifyPassword(password: string, salt: string, storedHash: string) {
  const derivedHash = scryptSync(password, salt, 64);
  const storedHashBuffer = Buffer.from(storedHash, "hex");

  return (
    derivedHash.length === storedHashBuffer.length &&
    timingSafeEqual(derivedHash, storedHashBuffer)
  );
}

function normalizeNickname(nickname: string) {
  return nickname.trim();
}

function validateNickname(nickname: string) {
  const normalized = normalizeNickname(nickname);
  const nicknamePattern = /^[\p{L}\p{N}_-]{2,20}$/u;

  if (!nicknamePattern.test(normalized)) {
    throw new Error("昵称需为 2-20 位，可使用中文、字母、数字、下划线或短横线。");
  }

  return normalized;
}

function validatePassword(password: string) {
  const normalized = password.trim();

  if (normalized.length < 6 || normalized.length > 32) {
    throw new Error("密码长度需在 6 到 32 位之间。");
  }

  return normalized;
}

function pruneExpiredSessions(store: StoreShape) {
  const now = Date.now();
  const usersById = new Map(store.users.map((user) => [user.id, user]));

  store.sessions = store.sessions.filter((session) => {
    if (new Date(session.expiresAt).getTime() <= now) {
      return false;
    }

    const user = usersById.get(session.userId);
    return Boolean(user && user.passwordUpdatedAt === session.passwordUpdatedAt);
  });
}

export function maskIpAddress(ip: string) {
  const value = String(ip || "").trim();

  if (!value) {
    return "hidden";
  }

  if (value.includes(".")) {
    const parts = value.split(".");

    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.*.*`;
    }
  }

  if (value.includes(":")) {
    const parts = value.split(":").filter(Boolean);

    if (parts.length >= 2) {
      return `${parts[0]}:${parts[1]}:*:*`;
    }
  }

  return "hidden";
}

function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    nickname: user.nickname,
    score: user.score,
    registeredIp: maskIpAddress(user.registeredIp),
    lastIp: maskIpAddress(user.lastIp),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function toLeaderboardEntry(user: UserRecord): LeaderboardEntry {
  return {
    id: user.id,
    nickname: user.nickname,
    ip: maskIpAddress(user.lastIp || user.registeredIp),
    score: user.score,
    updatedAt: user.updatedAt,
  };
}

export function registerUser(nickname: string, password: string, ip: string) {
  const normalizedNickname = validateNickname(nickname);
  const normalizedPassword = validatePassword(password);

  return updateLockedJsonFile(getStoreOptions(), (store) => {
    pruneExpiredSessions(store);

    const exists = store.users.some(
      (user) => user.nickname.toLowerCase() === normalizedNickname.toLowerCase(),
    );

    if (exists) {
      throw new Error("该昵称已被注册，请更换一个昵称。");
    }

    const now = nowIso();
    const { hash, salt } = hashPassword(normalizedPassword);
    const record: UserRecord = {
      id: randomUUID(),
      nickname: normalizedNickname,
      passwordHash: hash,
      passwordSalt: salt,
      passwordUpdatedAt: now,
      score: 0,
      registeredIp: ip,
      lastIp: ip,
      createdAt: now,
      updatedAt: now,
    };

    store.users.push(record);
    return toPublicUser(record);
  });
}

export function loginUser(nickname: string, password: string, ip: string) {
  const normalizedNickname = validateNickname(nickname);
  const normalizedPassword = validatePassword(password);

  return updateLockedJsonFile(getStoreOptions(), (store) => {
    pruneExpiredSessions(store);

    const user = store.users.find(
      (entry) => entry.nickname.toLowerCase() === normalizedNickname.toLowerCase(),
    );

    if (!user || !verifyPassword(normalizedPassword, user.passwordSalt, user.passwordHash)) {
      throw new Error("昵称或密码错误。");
    }

    user.lastIp = ip;
    user.updatedAt = nowIso();

    return toPublicUser(user);
  });
}

export function getUserById(userId: string) {
  const store = readStore();
  const user = store.users.find((entry) => entry.id === userId);
  return user ? toPublicUser(user) : null;
}

export function incrementUserScore(userId: string, ip: string) {
  return updateLockedJsonFile(getStoreOptions(), (store) => {
    pruneExpiredSessions(store);

    const user = store.users.find((entry) => entry.id === userId);

    if (!user) {
      throw new Error("用户不存在，请重新登录。");
    }

    user.score += 1;
    user.lastIp = ip;
    user.updatedAt = nowIso();
    return toPublicUser(user);
  });
}

export function getLeaderboard(limit = 30, minScore = 10) {
  const store = readStore();

  return store.users
    .filter((user) => user.score >= minScore)
    .sort((left, right) => {
      if (right.score !== left.score) {
        return right.score - left.score;
      }

      const leftTime = new Date(left.updatedAt).getTime();
      const rightTime = new Date(right.updatedAt).getTime();

      if (leftTime !== rightTime) {
        return leftTime - rightTime;
      }

      return left.nickname.localeCompare(right.nickname, "zh-CN");
    })
    .slice(0, limit)
    .map(toLeaderboardEntry);
}

export function createSessionForUser(userId: string) {
  return updateLockedJsonFile(getStoreOptions(), (store) => {
    pruneExpiredSessions(store);

    const user = store.users.find((entry) => entry.id === userId);

    if (!user) {
      throw new Error("用户不存在，请重新登录。");
    }

    const now = nowIso();
    const session: SessionRecord = {
      id: randomUUID(),
      userId: user.id,
      passwordUpdatedAt: user.passwordUpdatedAt,
      createdAt: now,
      expiresAt: new Date(Date.now() + sessionMaxAgeMs).toISOString(),
      lastSeenAt: now,
    };

    store.sessions.push(session);

    return {
      id: session.id,
      expiresAt: session.expiresAt,
    };
  });
}

export function revokeSession(sessionId: string) {
  return updateLockedJsonFile(getStoreOptions(), (store) => {
    const previousLength = store.sessions.length;
    store.sessions = store.sessions.filter((session) => session.id !== sessionId);
    return store.sessions.length !== previousLength;
  });
}

export function revokeUserSessions(userId: string) {
  return updateLockedJsonFile(getStoreOptions(), (store) => {
    const previousLength = store.sessions.length;
    store.sessions = store.sessions.filter((session) => session.userId !== userId);
    return previousLength - store.sessions.length;
  });
}

export function getUserBySessionId(sessionId: string) {
  return updateLockedJsonFile(getStoreOptions(), (store) => {
    pruneExpiredSessions(store);

    const session = store.sessions.find((entry) => entry.id === sessionId);

    if (!session) {
      return null;
    }

    const user = store.users.find((entry) => entry.id === session.userId);

    if (!user || user.passwordUpdatedAt !== session.passwordUpdatedAt) {
      store.sessions = store.sessions.filter((entry) => entry.id !== sessionId);
      return null;
    }

    const now = Date.now();
    const lastSeenAtMs = new Date(session.lastSeenAt).getTime();

    if (!Number.isNaN(lastSeenAtMs) && now - lastSeenAtMs >= sessionTouchWindowMs) {
      session.lastSeenAt = nowIso();
    }

    return toPublicUser(user);
  });
}

export function assertStoreHealthy() {
  const store = readStore();
  return {
    users: store.users.length,
    sessions: store.sessions.length,
  };
}

export const __testing = {
  emptyStore,
  getStorePath,
  readStore,
  writeStore,
};

