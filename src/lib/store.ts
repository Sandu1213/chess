import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";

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

type UserRecord = PublicUser & {
  passwordHash: string;
  passwordSalt: string;
};

type StoreShape = {
  users: UserRecord[];
};

const dataDirectory = join(process.cwd(), "data");
const storePath = join(dataDirectory, "store.json");
const initialStore: StoreShape = { users: [] };

function ensureDataDirectory() {
  mkdirSync(dataDirectory, { recursive: true });
}

function writeStore(store: StoreShape) {
  ensureDataDirectory();
  const tempPath = `${storePath}.tmp`;
  writeFileSync(tempPath, JSON.stringify(store, null, 2), "utf8");
  renameSync(tempPath, storePath);
}

function ensureStoreFile() {
  ensureDataDirectory();

  if (!existsSync(storePath)) {
    writeStore(initialStore);
  }
}

function readStore(): StoreShape {
  ensureStoreFile();

  try {
    const raw = readFileSync(storePath, "utf8");
    const parsed = JSON.parse(raw) as StoreShape;

    if (!Array.isArray(parsed.users)) {
      throw new Error("数据结构不合法");
    }

    return parsed;
  } catch {
    writeStore(initialStore);
    return initialStore;
  }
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

function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    nickname: user.nickname,
    score: user.score,
    registeredIp: user.registeredIp,
    lastIp: user.lastIp,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function toLeaderboardEntry(user: UserRecord): LeaderboardEntry {
  return {
    id: user.id,
    nickname: user.nickname,
    ip: user.lastIp || user.registeredIp,
    score: user.score,
    updatedAt: user.updatedAt,
  };
}

export function registerUser(nickname: string, password: string, ip: string) {
  const normalizedNickname = validateNickname(nickname);
  const normalizedPassword = validatePassword(password);
  const store = readStore();
  const exists = store.users.some(
    (user) => user.nickname.toLowerCase() === normalizedNickname.toLowerCase(),
  );

  if (exists) {
    throw new Error("该昵称已被注册，请更换一个昵称。");
  }

  const now = new Date().toISOString();
  const { hash, salt } = hashPassword(normalizedPassword);
  const record: UserRecord = {
    id: randomUUID(),
    nickname: normalizedNickname,
    passwordHash: hash,
    passwordSalt: salt,
    score: 0,
    registeredIp: ip,
    lastIp: ip,
    createdAt: now,
    updatedAt: now,
  };

  store.users.push(record);
  writeStore(store);

  return toPublicUser(record);
}

export function loginUser(nickname: string, password: string, ip: string) {
  const normalizedNickname = validateNickname(nickname);
  const normalizedPassword = validatePassword(password);
  const store = readStore();
  const user = store.users.find(
    (entry) => entry.nickname.toLowerCase() === normalizedNickname.toLowerCase(),
  );

  if (!user || !verifyPassword(normalizedPassword, user.passwordSalt, user.passwordHash)) {
    throw new Error("昵称或密码错误。");
  }

  user.lastIp = ip;
  user.updatedAt = new Date().toISOString();
  writeStore(store);

  return toPublicUser(user);
}

export function getUserById(userId: string) {
  const store = readStore();
  const user = store.users.find((entry) => entry.id === userId);
  return user ? toPublicUser(user) : null;
}

export function incrementUserScore(userId: string, ip: string) {
  const store = readStore();
  const user = store.users.find((entry) => entry.id === userId);

  if (!user) {
    throw new Error("用户不存在，请重新登录。");
  }

  user.score += 1;
  user.lastIp = ip;
  user.updatedAt = new Date().toISOString();
  writeStore(store);

  return toPublicUser(user);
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
