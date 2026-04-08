export type Locale = "zh" | "en";

export const defaultLocale: Locale = "zh";
export const localeStorageKey = "knightline.locale";

export function isLocale(value: string): value is Locale {
  return value === "zh" || value === "en";
}
