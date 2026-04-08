export type BoardTheme = "classic" | "slate" | "tide";

export const boardThemeStorageKey = "knightline.board-theme";
export const defaultBoardTheme: BoardTheme = "classic";

export const boardThemes: Record<
  BoardTheme,
  {
    label: string;
    description: string;
  }
> = {
  classic: {
    label: "经典绿",
    description: "常见绿白配色，清爽耐看。",
  },
  slate: {
    label: "黑白夜盘",
    description: "冷灰对比，更利落也更克制。",
  },
  tide: {
    label: "海湾彩盘",
    description: "青蓝珊瑚，更醒目也更活跃。",
  },
};

export function isBoardTheme(value: string): value is BoardTheme {
  return value in boardThemes;
}
