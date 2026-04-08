/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");

fs.rmSync(".next/dev/types", { recursive: true, force: true });

if (process.platform === "win32") {
  process.env.NEXT_BUILD_USE_WORKER_THREADS = "1";
  require("./next-build-worker-thread-patch.cjs");
}

const nextBin = require.resolve("next/dist/bin/next");

process.argv = [process.argv[0], nextBin, "build", ...process.argv.slice(2)];

require(nextBin);
