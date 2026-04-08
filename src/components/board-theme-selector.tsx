"use client";

import { useLocale } from "@/components/locale-provider";
import type { BoardTheme } from "@/lib/board-theme";

const themeCopy = {
  zh: {
    title: "\u68cb\u76d8\u4e3b\u9898",
    defaultCopy: "\u966a\u7ec3\u3001\u771f\u4eba\u5bf9\u6218\u548c\u5168\u5c4f\u68cb\u76d8\u5171\u4eab\u540c\u4e00\u5957\u4e3b\u9898\u3002",
    classic: {
      label: "\u7ecf\u5178\u7eff",
      description: "\u719f\u6089\u7684\u7eff\u8272\u4e0e\u8c61\u7259\u767d\u68cb\u76d8\uff0c\u5e72\u51c0\u76f4\u89c2\u3002",
    },
    slate: {
      label: "\u6697\u77f3\u591c",
      description: "\u9ed1\u767d\u5bf9\u6bd4\u66f4\u5f3a\uff0c\u89c6\u89c9\u66f4\u51b7\u9759\u5229\u843d\u3002",
    },
    tide: {
      label: "\u6f6e\u6c50\u8272",
      description: "\u84dd\u73ca\u745a\u914d\u8272\u66f4\u6709\u6d3b\u529b\uff0c\u68cb\u76d8\u89c6\u89c9\u66f4\u9c9c\u660e\u3002",
    },
  },
  en: {
    title: "Board Theme",
    defaultCopy: "Practice, PvP, and fullscreen boards all share the same theme.",
    classic: { label: "Classic Green", description: "The familiar green-and-ivory board, clean and timeless." },
    slate: { label: "Slate Night", description: "A restrained black-and-white board with sharper contrast." },
    tide: { label: "Tide Color", description: "A vivid blue-and-coral board with more visual energy." },
  },
} as const;

type BoardThemeSelectorProps = {
  theme: BoardTheme;
  onChange: (theme: BoardTheme) => void;
  copy?: string;
};

export function BoardThemeSelector({
  theme,
  onChange,
  copy,
}: BoardThemeSelectorProps) {
  const { locale } = useLocale();
  const text = themeCopy[locale];

  return (
    <section className="theme-card-shell rounded-[1.75rem] border border-white/10 bg-white/6 p-4 shadow-[0_24px_60px_rgba(15,23,42,0.28)] backdrop-blur-xl">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-sky-200/70">{text.title}</p>
        <p className="mt-2 text-sm leading-6 text-slate-300">{copy ?? text.defaultCopy}</p>
      </div>
      <div className="theme-list mt-4">
        {(["classic", "slate", "tide"] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => onChange(key)}
            className={["theme-pill", theme === key ? "active" : ""].filter(Boolean).join(" ")}
          >
            <span className={["theme-preview", `theme-${key}`].join(" ")} aria-hidden="true">
              <span className="theme-preview-light" />
              <span className="theme-preview-dark" />
            </span>
            <span className="theme-copy">
              <strong>{text[key].label}</strong>
              <span>{text[key].description}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
