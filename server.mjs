import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const rootDirectory = dirname(fileURLToPath(import.meta.url));
const publicDirectory = join(rootDirectory, "public");
const faviconPath = join(rootDirectory, "src", "app", "favicon.ico");
const vendorChessPath = join(rootDirectory, "node_modules", "chess.js", "dist", "esm", "chess.js");
const dataDirectory = process.env.DATA_DIR ? normalize(process.env.DATA_DIR) : join(rootDirectory, "data");
const storePath = join(dataDirectory, "store.json");
const sessionCookieName = "knightline_session";
const sessionSecret = process.env.AUTH_SECRET || "knightline-local-dev-secret";
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");

const initialStore = { users: [] };

function ensureDataDirectory() {
  mkdirSync(dataDirectory, { recursive: true });
}

function writeStore(store) {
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

function readStore() {
  ensureStoreFile();

  try {
    const raw = readFileSync(storePath, "utf8");
    const parsed = JSON.parse(raw);

    if (!Array.isArray(parsed.users)) {
      throw new Error("Invalid store structure");
    }

    return parsed;
  } catch {
    writeStore(initialStore);
    return { users: [] };
  }
}

function validateNickname(nickname) {
  const normalized = String(nickname || "").trim();
  const pattern = /^[\p{L}\p{N}_-]{2,20}$/u;

  if (!pattern.test(normalized)) {
    throw new Error("昵称需为 2-20 位，可使用中文、字母、数字、下划线或短横线。");
  }

  return normalized;
}

function validatePassword(password) {
  const normalized = String(password || "").trim();

  if (normalized.length < 6 || normalized.length > 32) {
    throw new Error("密码长度需在 6 到 32 位之间。");
  }

  return normalized;
}

function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  return {
    hash: scryptSync(password, salt, 64).toString("hex"),
    salt,
  };
}

function verifyPassword(password, salt, storedHash) {
  const derivedHash = scryptSync(password, salt, 64);
  const storedHashBuffer = Buffer.from(storedHash, "hex");

  return derivedHash.length === storedHashBuffer.length && timingSafeEqual(derivedHash, storedHashBuffer);
}

function toPublicUser(user) {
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

function getUserById(userId) {
  const store = readStore();
  const user = store.users.find((entry) => entry.id === userId);
  return user ? toPublicUser(user) : null;
}

function registerUser(nickname, password, ip) {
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
  const record = {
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

function loginUser(nickname, password, ip) {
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

function incrementUserScore(userId, ip) {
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

function getLeaderboard(limit = 30, minScore = 10) {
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
    .map((user) => ({
      id: user.id,
      nickname: user.nickname,
      ip: user.lastIp || user.registeredIp,
      score: user.score,
      updatedAt: user.updatedAt,
    }));
}

function parseCookies(cookieHeader = "") {
  return cookieHeader
    .split(";")
    .map((item) => item.trim())
    .filter(Boolean)
    .reduce((cookies, item) => {
      const separatorIndex = item.indexOf("=");

      if (separatorIndex === -1) {
        return cookies;
      }

      const key = item.slice(0, separatorIndex).trim();
      const value = item.slice(separatorIndex + 1).trim();
      cookies[key] = decodeURIComponent(value);
      return cookies;
    }, {});
}

function toBase64Url(value) {
  return Buffer.from(value, "utf8").toString("base64url");
}

function fromBase64Url(value) {
  return Buffer.from(value, "base64url").toString("utf8");
}

function signValue(value) {
  return createHmac("sha256", sessionSecret).update(value).digest("base64url");
}

function createSessionToken(user) {
  const payload = {
    userId: user.id,
    nickname: user.nickname,
    issuedAt: new Date().toISOString(),
  };
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  return `${encodedPayload}.${signValue(encodedPayload)}`;
}

function readSessionPayload(token) {
  if (!token) {
    return null;
  }

  const [encodedPayload, signature] = token.split(".");

  if (!encodedPayload || !signature) {
    return null;
  }

  const expectedSignature = signValue(encodedPayload);
  const providedSignature = Buffer.from(signature);
  const validSignature = Buffer.from(expectedSignature);

  if (providedSignature.length !== validSignature.length || !timingSafeEqual(providedSignature, validSignature)) {
    return null;
  }

  try {
    return JSON.parse(fromBase64Url(encodedPayload));
  } catch {
    return null;
  }
}
function serializeCookie(name, value, maxAge) {
  const segments = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
  ];

  if (process.env.NODE_ENV === "production") {
    segments.push("Secure");
  }

  if (typeof maxAge === "number") {
    segments.push(`Max-Age=${maxAge}`);
  }

  return segments.join("; ");
}

function getSessionUser(request) {
  const cookies = parseCookies(request.headers.cookie || "");
  const payload = readSessionPayload(cookies[sessionCookieName]);

  if (!payload) {
    return null;
  }

  return getUserById(payload.userId);
}

function getRequestIp(request) {
  const forwardedFor = request.headers["x-forwarded-for"];
  const realIp = request.headers["x-real-ip"];
  const candidate = Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor || realIp;
  const ip = String(candidate || request.socket.remoteAddress || "127.0.0.1")
    .split(",")[0]
    .trim();

  return ip === "::1" ? "127.0.0.1" : ip;
}

function json(response, statusCode, payload, extraHeaders = {}) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    ...extraHeaders,
  });
  response.end(JSON.stringify(payload));
}

function readRequestBody(request) {
  return new Promise((resolve, reject) => {
    let raw = "";

    request.on("data", (chunk) => {
      raw += chunk;

      if (raw.length > 1_000_000) {
        reject(new Error("请求体过大。"));
      }
    });

    request.on("end", () => {
      if (!raw) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("请求数据格式不正确。"));
      }
    });

    request.on("error", reject);
  });
}

function getMimeType(filePath) {
  switch (extname(filePath).toLowerCase()) {
    case ".html":
      return "text/html; charset=utf-8";
    case ".css":
      return "text/css; charset=utf-8";
    case ".js":
      return "application/javascript; charset=utf-8";
    case ".svg":
      return "image/svg+xml";
    case ".ico":
      return "image/x-icon";
    case ".png":
      return "image/png";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    default:
      return "application/octet-stream";
  }
}

function sendFile(response, filePath) {
  response.writeHead(200, {
    "Content-Type": getMimeType(filePath),
  });
  createReadStream(filePath).pipe(response);
}

function handleStaticAsset(pathname, response) {
  if (pathname === "/" || pathname === "/leaderboard" || pathname === "/leaderboard/") {
    const indexPath = join(publicDirectory, "index.html");

    if (existsSync(indexPath)) {
      sendFile(response, indexPath);
      return true;
    }
  }

  if (pathname === "/vendor/chess.js" && existsSync(vendorChessPath)) {
    sendFile(response, vendorChessPath);
    return true;
  }

  if (pathname === "/favicon.ico" && existsSync(faviconPath)) {
    sendFile(response, faviconPath);
    return true;
  }

  const relativePath = pathname.replace(/^\/+/, "");
  const targetPath = join(publicDirectory, relativePath);
  const normalizedPath = normalize(targetPath);

  if (!normalizedPath.startsWith(publicDirectory) || !existsSync(normalizedPath)) {
    return false;
  }

  sendFile(response, normalizedPath);
  return true;
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host || "127.0.0.1"}`);
  const pathname = url.pathname;

  try {
    if (request.method === "GET" && pathname === "/api/session") {
      json(response, 200, { user: getSessionUser(request) });
      return;
    }

    if (request.method === "GET" && pathname === "/api/leaderboard") {
      const sessionUser = getSessionUser(request);

      if (!sessionUser) {
        json(response, 401, { message: "请先登录后查看排行榜。" });
        return;
      }

      json(response, 200, { leaderboard: getLeaderboard() });
      return;
    }

    if (request.method === "GET" && pathname === "/healthz") {
      json(response, 200, { ok: true });
      return;
    }

    if (request.method === "POST" && pathname === "/api/auth/register") {
      const body = await readRequestBody(request);
      const user = registerUser(body.nickname, body.password, getRequestIp(request));
      json(
        response,
        200,
        {
          leaderboard: getLeaderboard(),
          user,
        },
        {
          "Set-Cookie": serializeCookie(sessionCookieName, createSessionToken(user), 60 * 60 * 24 * 30),
        },
      );
      return;
    }

    if (request.method === "POST" && pathname === "/api/auth/login") {
      const body = await readRequestBody(request);
      const user = loginUser(body.nickname, body.password, getRequestIp(request));
      json(
        response,
        200,
        {
          leaderboard: getLeaderboard(),
          user,
        },
        {
          "Set-Cookie": serializeCookie(sessionCookieName, createSessionToken(user), 60 * 60 * 24 * 30),
        },
      );
      return;
    }
    if (request.method === "POST" && pathname === "/api/auth/logout") {
      json(
        response,
        200,
        { ok: true },
        {
          "Set-Cookie": serializeCookie(sessionCookieName, "", 0),
        },
      );
      return;
    }

    if (request.method === "POST" && pathname === "/api/game/win") {
      const sessionUser = getSessionUser(request);

      if (!sessionUser) {
        json(response, 401, { message: "请先登录后再累计积分。" });
        return;
      }

      const user = incrementUserScore(sessionUser.id, getRequestIp(request));
      json(response, 200, {
        leaderboard: getLeaderboard(),
        user,
      });
      return;
    }

    if (request.method === "GET" || request.method === "HEAD") {
      if (handleStaticAsset(pathname, response)) {
        return;
      }
    }

    json(response, 404, { message: "页面不存在。" });
  } catch (error) {
    json(response, 400, {
      message: error instanceof Error ? error.message : "请求处理失败。",
    });
  }
});

server.listen(port, host, () => {
  console.log(`Knightline Chess Arena running at http://${host}:${port}`);
});
