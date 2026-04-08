import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function createTempDataDir() {
  const previous = process.env.DATA_DIR;
  const tempDir = mkdtempSync(join(tmpdir(), "knightline-tests-"));
  process.env.DATA_DIR = tempDir;

  return () => {
    if (previous === undefined) {
      delete process.env.DATA_DIR;
    } else {
      process.env.DATA_DIR = previous;
    }

    rmSync(tempDir, { recursive: true, force: true });
  };
}
