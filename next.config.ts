import type { NextConfig } from "next";

const useWorkerThreads = process.env.NEXT_BUILD_USE_WORKER_THREADS === "1";

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: ["192.168.50.168", "127.0.0.1", "localhost"],
  env: {
    TRUST_PROXY_HEADERS: process.env.TRUST_PROXY_HEADERS ?? "true",
  },
  turbopack: {
    resolveAlias: {
      "@/lib/ip": "./ip-restore.ts",
    },
  },
  ...(useWorkerThreads
    ? {
        experimental: {
          workerThreads: true,
        },
      }
    : {}),
};

export default nextConfig;
