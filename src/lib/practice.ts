import { randomUUID } from "node:crypto";
import { Chess, type Square } from "chess.js";
import { chooseBotMove, isDifficulty, type BotMove, type Difficulty } from "./chess-bot";
import { getUserById, incrementUserScore } from "./store";
import { updateRuntimeState, type PracticeSessionRecord, type RuntimeState } from "./runtime-store";

export type PracticeWinner = "player" | "bot" | "draw" | null;

export type PracticeSessionState = {
  id: string;
  difficulty: Difficulty;
  fen: string;
  moves: string[];
  status: "playing" | "finished";
  winner: PracticeWinner;
  snapshotCount: number;
  rewarded: boolean;
};

const sessionTtlMs = 30 * 60_000;

function nowIso() {
  return new Date().toISOString();
}

function nowMs() {
  return Date.now();
}

function getWinner(game: Chess): PracticeWinner {
  if (!game.isGameOver()) {
    return null;
  }

  if (game.isCheckmate()) {
    return game.turn() === "b" ? "player" : "bot";
  }

  return "draw";
}

function cleanupSessions(state: RuntimeState) {
  const cutoff = nowMs() - sessionTtlMs;
  state.practiceSessions = state.practiceSessions.filter((session) => session.lastSeenAt >= cutoff);
}

function getRequiredSession(state: RuntimeState, sessionId: string) {
  cleanupSessions(state);

  const session = state.practiceSessions.find((entry) => entry.id === sessionId);

  if (!session) {
    throw new Error("练习对局已失效，请重新开始。");
  }

  return session;
}

function createGameFromSession(session: PracticeSessionRecord) {
  return new Chess(session.fen);
}

function toClientSession(session: PracticeSessionRecord): PracticeSessionState {
  const game = createGameFromSession(session);

  return {
    id: session.id,
    difficulty: session.difficulty,
    fen: session.fen,
    moves: [...session.moves],
    status: game.isGameOver() ? "finished" : "playing",
    winner: getWinner(game),
    snapshotCount: session.snapshots.length,
    rewarded: session.rewarded,
  };
}

function touchSession(session: PracticeSessionRecord, userId: string | null) {
  session.lastSeenAt = nowMs();
  session.updatedAt = nowIso();

  if (userId && !session.rewarded && !session.ownerId) {
    session.ownerId = userId;
  }
}

function syncGameState(
  session: PracticeSessionRecord,
  game: Chess,
  nextMoves: string[],
  pushSnapshot: boolean,
) {
  session.fen = game.fen();
  session.moves = nextMoves;
  session.updatedAt = nowIso();

  if (pushSnapshot) {
    session.snapshots = [...session.snapshots, session.fen];
  }
}

export function createPracticeSession(difficulty: Difficulty, userId: string | null) {
  return updateRuntimeState((state) => {
    cleanupSessions(state);

    const game = new Chess();
    const session: PracticeSessionRecord = {
      id: randomUUID(),
      difficulty,
      fen: game.fen(),
      moves: [],
      createdAt: nowIso(),
      updatedAt: nowIso(),
      lastSeenAt: nowMs(),
      ownerId: userId,
      rewarded: false,
      snapshots: [game.fen()],
    };

    state.practiceSessions.push(session);
    return toClientSession(session);
  });
}

export function setPracticeDifficulty(
  sessionId: string,
  difficulty: Difficulty,
  userId: string | null,
) {
  return updateRuntimeState((state) => {
    const session = getRequiredSession(state, sessionId);
    touchSession(session, userId);
    session.difficulty = difficulty;
    return toClientSession(session);
  });
}

export function getPracticeSession(sessionId: string, userId: string | null) {
  return updateRuntimeState((state) => {
    const session = getRequiredSession(state, sessionId);
    touchSession(session, userId);
    return toClientSession(session);
  });
}

export function submitPracticeMove(
  sessionId: string,
  userId: string | null,
  input: {
    from: string;
    to: string;
    promotion?: string;
    difficulty?: string;
  },
): {
  session: PracticeSessionState;
  botMove: BotMove | null;
} {
  return updateRuntimeState((state) => {
    const session = getRequiredSession(state, sessionId);
    touchSession(session, userId);

    const requestedDifficulty = input.difficulty;

    if (requestedDifficulty && isDifficulty(requestedDifficulty)) {
      session.difficulty = requestedDifficulty;
    }

    const game = createGameFromSession(session);

    if (game.isGameOver()) {
      throw new Error("当前对局已结束，请重新开始。");
    }

    if (game.turn() !== "w") {
      throw new Error("当前不允许白方之外的走子。");
    }

    const move = game.move({
      from: String(input.from || "") as Square,
      to: String(input.to || "") as Square,
      promotion: typeof input.promotion === "string" ? input.promotion : "q",
    });

    if (!move) {
      throw new Error("非法走子。");
    }

    const playerMoves = [...session.moves, move.san];
    syncGameState(session, game, playerMoves, true);

    if (game.isGameOver()) {
      return {
        session: toClientSession(session),
        botMove: null,
      };
    }

    const botMove = chooseBotMove(game.fen(), session.difficulty);

    if (!botMove) {
      return {
        session: toClientSession(session),
        botMove: null,
      };
    }

    const botResult = game.move({
      from: botMove.from,
      to: botMove.to,
      promotion: botMove.promotion,
    });

    if (!botResult) {
      throw new Error("AI 落子失败，请重新开始对局。");
    }

    syncGameState(session, game, [...playerMoves, botResult.san], true);

    return {
      session: toClientSession(session),
      botMove,
    };
  });
}

export function undoPracticeSession(sessionId: string, userId: string | null) {
  return updateRuntimeState((state) => {
    const session = getRequiredSession(state, sessionId);
    touchSession(session, userId);

    const game = createGameFromSession(session);

    if (game.isGameOver()) {
      throw new Error("对局已结束，无法悔棋，请重新开始。");
    }

    const historyLength = session.moves.length;

    if (historyLength === 0) {
      return toClientSession(session);
    }

    const stepsToUndo = game.turn() === "w" ? 2 : 1;
    const actualSteps = Math.min(historyLength, stepsToUndo);
    const nextSnapshotLength = Math.max(1, session.snapshots.length - actualSteps);
    const nextFen = session.snapshots[nextSnapshotLength - 1];

    session.fen = nextFen;
    session.moves = session.moves.slice(0, nextSnapshotLength - 1);
    session.snapshots = session.snapshots.slice(0, nextSnapshotLength);
    session.updatedAt = nowIso();

    return toClientSession(session);
  });
}

export function claimPracticeWin(sessionId: string, userId: string, ip: string) {
  const rewardState = updateRuntimeState((state) => {
    const session = getRequiredSession(state, sessionId);
    touchSession(session, userId);

    if (session.ownerId && session.ownerId !== userId) {
      throw new Error("该练习对局不属于当前账号。");
    }

    const game = createGameFromSession(session);

    if (getWinner(game) !== "player") {
      throw new Error("当前练习对局尚未达成有效胜利。");
    }

    if (session.rewarded) {
      return { alreadyRewarded: true };
    }

    session.ownerId = userId;
    session.rewarded = true;
    session.updatedAt = nowIso();

    return { alreadyRewarded: false };
  });

  if (rewardState.alreadyRewarded) {
    const existingUser = getUserById(userId);

    if (!existingUser) {
      throw new Error("用户不存在，请重新登录。");
    }

    return existingUser;
  }

  return incrementUserScore(userId, ip);
}

export function clearPracticeSessionsForTests() {
  return updateRuntimeState((state) => {
    state.practiceSessions = [];
  });
}

export function forcePracticeFenForTests(sessionId: string, fen: string) {
  return updateRuntimeState((state) => {
    const session = getRequiredSession(state, sessionId);
    session.fen = fen;
    session.moves = [];
    session.snapshots = [fen];
    session.updatedAt = nowIso();
    return toClientSession(session);
  });
}

