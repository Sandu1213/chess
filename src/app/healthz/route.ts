import { NextResponse } from "next/server";
import { assertRuntimeHealthy } from "@/lib/runtime-store";
import { assertStoreHealthy } from "@/lib/store";

export const runtime = "nodejs";

export function GET() {
  try {
    const store = assertStoreHealthy();
    const runtime = assertRuntimeHealthy();

    return NextResponse.json({
      ok: true,
      timestamp: new Date().toISOString(),
      store,
      runtime,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Health check failed.";

    return NextResponse.json(
      {
        ok: false,
        message,
      },
      { status: 500 },
    );
  }
}

