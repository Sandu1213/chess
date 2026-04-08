"use client";

import { type BoardTheme } from "@/lib/board-theme";

const files = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;

const pieceMap: Record<string, string> = {
  p: "♟",
  r: "♜",
  n: "♞",
  b: "♝",
  q: "♛",
  k: "♚",
  P: "♙",
  R: "♖",
  N: "♘",
  B: "♗",
  Q: "♕",
  K: "♔",
};

function parseFenBoard(fen: string) {
  return fen
    .split(" ")[0]
    .split("/")
    .map((row) => {
      const expanded: string[] = [];

      for (const symbol of row) {
        const emptyCount = Number(symbol);

        if (Number.isNaN(emptyCount)) {
          expanded.push(symbol);
          continue;
        }

        for (let index = 0; index < emptyCount; index += 1) {
          expanded.push("");
        }
      }

      return expanded;
    });
}

type ChessboardProps = {
  fen: string;
  selectedSquare: string | null;
  legalTargets: string[];
  disabled: boolean;
  onSquareClick: (square: string) => void;
  theme?: BoardTheme;
  className?: string;
};

export function Chessboard({
  fen,
  selectedSquare,
  legalTargets,
  disabled,
  onSquareClick,
  theme = "classic",
  className,
}: ChessboardProps) {
  const board = parseFenBoard(fen);
  const legalTargetSet = new Set(legalTargets);

  return (
    <div className={["board-shell", `theme-${theme}`, className].filter(Boolean).join(" ")}>
      <div className="board-grid">
        {board.map((row, rowIndex) =>
          row.map((piece, fileIndex) => {
            const rank = 8 - rowIndex;
            const square = `${files[fileIndex]}${rank}`;
            const isDark = (rowIndex + fileIndex) % 2 === 1;
            const isSelected = square === selectedSquare;
            const isLegalTarget = legalTargetSet.has(square);
            const pieceTone = piece && piece === piece.toUpperCase() ? "white" : "black";

            return (
              <button
                key={square}
                type="button"
                disabled={disabled}
                onClick={() => onSquareClick(square)}
                aria-label={`棋盘位置 ${square}`}
                className={[
                  "board-square",
                  isDark ? "dark" : "light",
                  isSelected ? "selected" : "",
                  isLegalTarget ? "target" : "",
                  disabled ? "disabled" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                {fileIndex === 0 ? <span className="square-label-rank">{rank}</span> : null}
                {rank === 1 ? <span className="square-label-file">{files[fileIndex]}</span> : null}
                {isLegalTarget ? <span className="square-marker" /> : null}
                <span className={["square-piece", pieceTone].join(" ")}>{pieceMap[piece] ?? ""}</span>
              </button>
            );
          }),
        )}
      </div>
    </div>
  );
}
