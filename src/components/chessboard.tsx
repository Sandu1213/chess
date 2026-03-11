"use client";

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
};

export function Chessboard({
  fen,
  selectedSquare,
  legalTargets,
  disabled,
  onSquareClick,
}: ChessboardProps) {
  const board = parseFenBoard(fen);
  const legalTargetSet = new Set(legalTargets);

  return (
    <div className="w-full rounded-[2rem] border border-[#8e673b]/70 bg-[linear-gradient(145deg,#7c542a,#452b14)] p-3.5 shadow-[inset_0_1px_0_rgba(255,245,228,0.12),0_25px_90px_rgba(15,23,42,0.55)]">
      <div className="grid grid-cols-8 overflow-hidden rounded-[1.4rem] border border-[#4d3018]/60">
        {board.map((row, rowIndex) =>
          row.map((piece, fileIndex) => {
            const rank = 8 - rowIndex;
            const square = `${files[fileIndex]}${rank}`;
            const isDark = (rowIndex + fileIndex) % 2 === 1;
            const isSelected = square === selectedSquare;
            const isLegalTarget = legalTargetSet.has(square);

            return (
              <button
                key={square}
                type="button"
                disabled={disabled}
                onClick={() => onSquareClick(square)}
                aria-label={`棋盘位置 ${square}`}
                className={[
                  "group relative flex aspect-square select-none items-center justify-center transition-all duration-150",
                  isDark
                    ? "bg-[repeating-linear-gradient(12deg,#a9774b_0_10px,#8b5d36_10px_20px,#b78352_20px_30px)] text-[#161311]"
                    : "bg-[repeating-linear-gradient(12deg,#dfbb8c_0_10px,#e8cba2_10px_20px,#d4ab78_20px_30px)] text-[#161311]",
                  disabled ? "cursor-not-allowed" : "cursor-pointer hover:brightness-110",
                  isSelected ? "ring-4 ring-sky-400/90 ring-inset" : "",
                ].join(" ")}
              >
                {fileIndex === 0 ? (
                  <span
                    className={[
                      "pointer-events-none absolute left-1.5 top-1 text-[10px] font-semibold uppercase tracking-[0.2em]",
                      isDark ? "text-[#fff4e0]/75" : "text-[#5c381b]/70",
                    ].join(" ")}
                  >
                    {rank}
                  </span>
                ) : null}
                {rank === 1 ? (
                  <span
                    className={[
                      "pointer-events-none absolute bottom-1 right-1.5 text-[10px] font-semibold uppercase tracking-[0.2em]",
                      isDark ? "text-[#fff4e0]/75" : "text-[#5c381b]/70",
                    ].join(" ")}
                  >
                    {files[fileIndex]}
                  </span>
                ) : null}
                {isLegalTarget ? (
                  <span className="pointer-events-none absolute h-3.5 w-3.5 rounded-full bg-emerald-400/80 shadow-[0_0_18px_rgba(74,222,128,0.8)]" />
                ) : null}
                <span
                  className={[
                    "relative z-10 text-[clamp(1.8rem,4vw,3rem)] leading-none",
                    piece && piece === piece.toUpperCase()
                      ? "text-white drop-shadow-[0_1px_0_rgba(0,0,0,0.3)]"
                      : "text-[#111111] drop-shadow-[0_1px_0_rgba(255,255,255,0.18)]",
                  ].join(" ")}
                >
                  {pieceMap[piece] ?? ""}
                </span>
              </button>
            );
          }),
        )}
      </div>
    </div>
  );
}
