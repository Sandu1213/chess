import { NextRequest, NextResponse } from "next/server";
import { optionsResponse, rateLimitResponse, requestGuardResponse } from "@/lib/api-response";
import { getSessionUserFromRequest } from "@/lib/auth";
import { difficultyLabels, isDifficulty, type Difficulty } from "@/lib/chess-bot";
import { getRequestIp } from "@/lib/ip";
import {
  createPracticeSession,
  getPracticeSession,
  setPracticeDifficulty,
  submitPracticeMove,
  undoPracticeSession,
} from "@/lib/practice";
import { RateLimitError, enforceRateLimit } from "@/lib/rate-limit";
import { RequestGuardError, assertTrustedMutationRequest } from "@/lib/request-guard";

export const runtime = "nodejs";

function parseDifficulty(value: string | undefined): Difficulty {
  return value && isDifficulty(value) ? value : "medium";
}

export function OPTIONS() {
  return optionsResponse(["GET", "POST", "PATCH"]);
}

export async function POST(request: NextRequest) {
  try {
    assertTrustedMutationRequest(request);

    const sessionUser = getSessionUserFromRequest(request);
    const body = (await request.json().catch(() => ({}))) as {
      difficulty?: string;
    };
    const rateKey = `${sessionUser?.id ?? getRequestIp(request)}:create-practice`;

    enforceRateLimit(
      {
        bucket: "practice-session-create",
        key: rateKey,
        limit: 40,
        windowMs: 10 * 60_000,
      },
      "创建练习对局过于频繁，请稍后再试。",
    );

    const difficulty = parseDifficulty(body.difficulty);
    const session = createPracticeSession(difficulty, sessionUser?.id ?? null);

    return NextResponse.json({
      session,
      difficultyLabel: difficultyLabels[difficulty],
    });
  } catch (error) {
    if (error instanceof RequestGuardError) {
      return requestGuardResponse(error);
    }

    if (error instanceof RateLimitError) {
      return rateLimitResponse(error);
    }

    const message = error instanceof Error ? error.message : "Unable to create practice session.";

    return NextResponse.json(
      {
        message,
      },
      { status: 400 },
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const sessionUser = getSessionUserFromRequest(request);
    const sessionId = request.nextUrl.searchParams.get("sessionId");

    if (!sessionId) {
      return NextResponse.json(
        {
          message: "Missing practice session id.",
        },
        { status: 400 },
      );
    }

    const session = getPracticeSession(sessionId, sessionUser?.id ?? null);

    return NextResponse.json({
      session,
      difficultyLabel: difficultyLabels[session.difficulty],
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to read practice session.";

    return NextResponse.json(
      {
        message,
      },
      { status: 400 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    assertTrustedMutationRequest(request);

    const sessionUser = getSessionUserFromRequest(request);
    const body = (await request.json()) as {
      action?: string;
      sessionId?: string;
      difficulty?: string;
      from?: string;
      to?: string;
      promotion?: string;
    };

    const rateKey = `${sessionUser?.id ?? getRequestIp(request)}:${body.sessionId ?? "unknown"}:${body.action ?? "unknown"}`;
    enforceRateLimit(
      {
        bucket: "practice-session-update",
        key: rateKey,
        limit: 240,
        windowMs: 10 * 60_000,
      },
      "练习对局操作过于频繁，请稍后再试。",
    );

    if (!body.sessionId) {
      return NextResponse.json(
        {
          message: "Missing practice session id.",
        },
        { status: 400 },
      );
    }

    const userId = sessionUser?.id ?? null;

    if (body.action === "undo") {
      const session = undoPracticeSession(body.sessionId, userId);
      return NextResponse.json({
        session,
        difficultyLabel: difficultyLabels[session.difficulty],
      });
    }

    if (body.action === "set-difficulty") {
      const difficulty = parseDifficulty(body.difficulty);
      const session = setPracticeDifficulty(body.sessionId, difficulty, userId);
      return NextResponse.json({
        session,
        difficultyLabel: difficultyLabels[session.difficulty],
      });
    }

    if (body.action === "move") {
      const result = submitPracticeMove(body.sessionId, userId, {
        from: body.from ?? "",
        to: body.to ?? "",
        promotion: body.promotion,
        difficulty: body.difficulty,
      });

      return NextResponse.json({
        session: result.session,
        botMove: result.botMove,
        difficultyLabel: difficultyLabels[result.session.difficulty],
      });
    }

    return NextResponse.json(
      {
        message: "Unsupported practice action.",
      },
      { status: 400 },
    );
  } catch (error) {
    if (error instanceof RequestGuardError) {
      return requestGuardResponse(error);
    }

    if (error instanceof RateLimitError) {
      return rateLimitResponse(error);
    }

    const message = error instanceof Error ? error.message : "Practice session update failed.";

    return NextResponse.json(
      {
        message,
      },
      { status: 400 },
    );
  }
}
