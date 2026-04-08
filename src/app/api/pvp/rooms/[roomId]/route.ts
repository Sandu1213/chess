import { NextRequest, NextResponse } from "next/server";
import { getSessionUserFromRequest } from "@/lib/auth";
import { getRoomStateForUser } from "@/lib/pvp";

export const runtime = "nodejs";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ roomId: string }> },
) {
  const sessionUser = getSessionUserFromRequest(request);

  if (!sessionUser) {
    return NextResponse.json(
      {
        message: "请先登录后进入真人对战。",
      },
      { status: 401 },
    );
  }

  try {
    const { roomId } = await context.params;
    return NextResponse.json(getRoomStateForUser(roomId, sessionUser.id));
  } catch (error) {
    const message = error instanceof Error ? error.message : "无法读取房间状态。";
    const status = message === "房间不存在或已关闭。" ? 404 : message === "该房间不允许旁观。" ? 403 : 400;

    return NextResponse.json(
      {
        message,
      },
      { status },
    );
  }
}
