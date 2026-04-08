import { Chess, type Move, type Square } from "chess.js";

export type Difficulty = "easy" | "medium" | "hard";

export type BotMove = {
  from: Square;
  to: Square;
  promotion?: "q" | "r" | "b" | "n";
  san: string;
};

export const difficultyLabels: Record<Difficulty, string> = {
  easy: "入门",
  medium: "进阶",
  hard: "大师",
};

export function isDifficulty(value: string): value is Difficulty {
  return value === "easy" || value === "medium" || value === "hard";
}

function toPromotionPiece(
  promotion?: string,
): "q" | "r" | "b" | "n" | undefined {
  if (
    promotion === "q" ||
    promotion === "r" ||
    promotion === "b" ||
    promotion === "n"
  ) {
    return promotion;
  }

  return undefined;
}

const pieceValues: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

function moveToBotMove(move: Move): BotMove {
  return {
    from: move.from,
    to: move.to,
    promotion: toPromotionPiece(move.promotion),
    san: move.san,
  };
}

function getPositionalBonus(piece: string, color: "w" | "b", rank: number, file: number) {
  const distanceToCenter = Math.abs(3.5 - file) + Math.abs(3.5 - rank);
  const centralized = Math.max(0, 4 - distanceToCenter);
  const advancement = color === "b" ? rank - 1 : 6 - rank;

  if (piece === "p") {
    return advancement * 6 + centralized * 4;
  }

  if (piece === "n" || piece === "b") {
    return centralized * 12;
  }

  if (piece === "r") {
    return advancement * 3 + centralized * 3;
  }

  if (piece === "q") {
    return centralized * 7;
  }

  if (piece === "k") {
    return -centralized * 10;
  }

  return 0;
}

function evaluateBoard(game: Chess) {
  if (game.isCheckmate()) {
    return game.turn() === "w" ? 100000 : -100000;
  }

  if (game.isDraw()) {
    return 0;
  }

  let score = 0;
  const board = game.board();

  for (let rank = 0; rank < board.length; rank += 1) {
    for (let file = 0; file < board[rank].length; file += 1) {
      const piece = board[rank][file];

      if (!piece) {
        continue;
      }

      const value =
        pieceValues[piece.type] + getPositionalBonus(piece.type, piece.color, rank, file);

      score += piece.color === "b" ? value : -value;
    }
  }

  const mobility = game.moves().length;
  score += game.turn() === "b" ? mobility * 2 : -mobility * 2;

  return score;
}

function moveHeuristic(move: Move) {
  let score = 0;

  if (move.captured) {
    score += pieceValues[move.captured] + 50;
  }

  if (move.promotion) {
    score += pieceValues[move.promotion] + 80;
  }

  if (move.san.includes("+")) {
    score += 30;
  }

  if (move.san.includes("#")) {
    score += 1000;
  }

  return score;
}

function orderedMoves(game: Chess) {
  return game
    .moves({ verbose: true })
    .sort((left, right) => moveHeuristic(right) - moveHeuristic(left));
}

function minimax(game: Chess, depth: number, alpha: number, beta: number): number {
  if (depth === 0 || game.isGameOver()) {
    return evaluateBoard(game);
  }

  const moves = orderedMoves(game);

  if (game.turn() === "b") {
    let value = Number.NEGATIVE_INFINITY;

    for (const move of moves) {
      game.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion,
      });
      value = Math.max(value, minimax(game, depth - 1, alpha, beta));
      game.undo();
      alpha = Math.max(alpha, value);

      if (alpha >= beta) {
        break;
      }
    }

    return value;
  }

  let value = Number.POSITIVE_INFINITY;

  for (const move of moves) {
    game.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion,
    });
    value = Math.min(value, minimax(game, depth - 1, alpha, beta));
    game.undo();
    beta = Math.min(beta, value);

    if (alpha >= beta) {
      break;
    }
  }

  return value;
}

export function chooseBotMove(fen: string, difficulty: Difficulty) {
  const game = new Chess(fen);
  const legalMoves = game.moves({ verbose: true });

  if (legalMoves.length === 0) {
    return null;
  }

  if (difficulty === "easy") {
    const move = legalMoves[Math.floor(Math.random() * legalMoves.length)];
    return moveToBotMove(move);
  }

  const candidateDepth =
    difficulty === "hard"
      ? legalMoves.length <= 12
        ? 3
        : 2
      : 1;

  const scoredMoves = legalMoves.map((move) => {
    game.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion,
    });
    const score = minimax(
      game,
      Math.max(0, candidateDepth - 1),
      Number.NEGATIVE_INFINITY,
      Number.POSITIVE_INFINITY,
    );
    game.undo();
    return { move, score };
  });

  scoredMoves.sort((left, right) => right.score - left.score);

  if (difficulty === "medium") {
    const windowedCandidates = scoredMoves.slice(0, Math.min(3, scoredMoves.length));
    const move =
      windowedCandidates[Math.floor(Math.random() * windowedCandidates.length)]?.move ??
      scoredMoves[0].move;
    return moveToBotMove(move);
  }

  return moveToBotMove(scoredMoves[0].move);
}
