import { randomBytes } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";

type JsonFileOptions<T> = {
  fileName: string;
  emptyValue: () => T;
  validate: (value: unknown) => T;
  corruptMessage: string;
};

const lockWaitArray = new Int32Array(new SharedArrayBuffer(4));
const lockRetryMs = 50;
const lockTimeoutMs = 10_000;
const lockStaleMs = 30_000;

function sleepMs(durationMs: number) {
  Atomics.wait(lockWaitArray, 0, 0, Math.max(1, durationMs));
}

function nowIso() {
  return new Date().toISOString();
}

export function getDataDirectory() {
  const configured = process.env.DATA_DIR?.trim();
  return configured ? resolve(configured) : join(process.cwd(), "data");
}

export function getDataFilePath(fileName: string) {
  return join(getDataDirectory(), fileName);
}

export function ensureDataDirectory() {
  mkdirSync(getDataDirectory(), { recursive: true });
}

function writeJsonFile(filePath: string, value: unknown) {
  ensureDataDirectory();

  const tempPath = `${filePath}.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  writeFileSync(tempPath, JSON.stringify(value, null, 2), "utf8");
  renameSync(tempPath, filePath);
}

function ensureJsonFile<T>({ fileName, emptyValue }: Pick<JsonFileOptions<T>, "fileName" | "emptyValue">) {
  const filePath = getDataFilePath(fileName);
  ensureDataDirectory();

  if (!existsSync(filePath)) {
    writeJsonFile(filePath, emptyValue());
  }

  return filePath;
}

function backupCorruptFile(filePath: string) {
  if (!existsSync(filePath)) {
    return null;
  }

  const backupPath = `${filePath}.corrupt-${nowIso().replace(/[.:]/g, "-")}.bak`;
  copyFileSync(filePath, backupPath);
  return backupPath;
}

function readJsonFile<T>({
  fileName,
  emptyValue,
  validate,
  corruptMessage,
}: JsonFileOptions<T>) {
  const filePath = ensureJsonFile({ fileName, emptyValue });

  try {
    const raw = readFileSync(filePath, "utf8");
    return validate(JSON.parse(raw) as unknown);
  } catch {
    const backupPath = (() => {
      try {
        return backupCorruptFile(filePath);
      } catch {
        return null;
      }
    })();

    const detail = backupPath
      ? `已备份损坏数据到 ${backupPath}，请人工恢复。`
      : "请检查数据文件并从备份恢复。";

    throw new Error(`${corruptMessage}${detail}`);
  }
}

function isLockStale(lockPath: string) {
  try {
    return Date.now() - statSync(lockPath).mtimeMs > lockStaleMs;
  } catch {
    return false;
  }
}

function withFileLock<T>(filePath: string, callback: () => T) {
  ensureDataDirectory();

  const lockPath = `${filePath}.lock`;
  const deadline = Date.now() + lockTimeoutMs;

  while (true) {
    try {
      mkdirSync(lockPath);
      break;
    } catch (error) {
      const code = error && typeof error === "object" ? (error as { code?: string }).code : undefined;

      if (code !== "EEXIST") {
        throw error;
      }

      if (isLockStale(lockPath)) {
        rmSync(lockPath, { recursive: true, force: true });
        continue;
      }

      if (Date.now() >= deadline) {
        throw new Error(`数据文件锁等待超时：${filePath}`);
      }

      sleepMs(lockRetryMs);
    }
  }

  try {
    return callback();
  } finally {
    rmSync(lockPath, { recursive: true, force: true });
  }
}

export function readLockedJsonFile<T>(options: JsonFileOptions<T>) {
  return withFileLock(getDataFilePath(options.fileName), () => readJsonFile(options));
}

export function updateLockedJsonFile<T, TResult>(
  options: JsonFileOptions<T>,
  updater: (value: T) => TResult,
) {
  return withFileLock(getDataFilePath(options.fileName), () => {
    const value = readJsonFile(options);
    const result = updater(value);
    writeJsonFile(getDataFilePath(options.fileName), value);
    return result;
  });
}

