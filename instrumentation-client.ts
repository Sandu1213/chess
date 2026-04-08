type Locale = "zh" | "en";

const localeStorageKey = "knightline.locale";
const defaultLocale: Locale = "zh";

function isLocale(value: string | null): value is Locale {
  return value === "zh" || value === "en";
}

function getLocaleToggleButton(locale: Locale) {
  const buttonLabel = locale === "zh" ? "\u4e2d" : "EN";
  const buttons = document.querySelectorAll<HTMLButtonElement>(
    '[aria-label="\u8bed\u8a00"] button, [aria-label="Language"] button',
  );

  return Array.from(buttons).find((button) => button.textContent?.trim() === buttonLabel) ?? null;
}

function getDocumentLocale(locale: Locale) {
  return locale === "zh" ? "zh-CN" : "en";
}

function installLocaleHydrationGuard() {
  if (typeof window === "undefined") {
    return;
  }

  let storedLocale: Locale | null = null;

  try {
    const initialLocale = window.localStorage.getItem(localeStorageKey);
    storedLocale = isLocale(initialLocale) ? initialLocale : null;
  } catch {
    return;
  }

  if (!storedLocale || storedLocale === defaultLocale) {
    return;
  }

  const storagePrototype = Storage.prototype;
  const originalGetItem = storagePrototype.getItem;
  const originalSetItem = storagePrototype.setItem;
  let restored = false;

  const restoreStorage = () => {
    if (restored) {
      return;
    }

    restored = true;
    storagePrototype.getItem = originalGetItem;
    storagePrototype.setItem = originalSetItem;
  };

  storagePrototype.getItem = function (this: Storage, key: string) {
    if (!restored && this === window.localStorage && key === localeStorageKey) {
      return null;
    }

    return originalGetItem.call(this, key);
  };

  storagePrototype.setItem = function (this: Storage, key: string, value: string) {
    if (!restored && this === window.localStorage && key === localeStorageKey && value === defaultLocale) {
      return;
    }

    return originalSetItem.call(this, key, value);
  };

  let attempts = 0;
  const maxAttempts = 40;
  const targetDocumentLocale = getDocumentLocale(storedLocale);

  const applyStoredLocale = () => {
    if (document.documentElement.lang === targetDocumentLocale) {
      restoreStorage();
      return;
    }

    const button = getLocaleToggleButton(storedLocale);

    if (button) {
      restoreStorage();
      button.click();
    }

    attempts += 1;

    if (attempts >= maxAttempts || document.documentElement.lang === targetDocumentLocale) {
      restoreStorage();
      return;
    }

    window.setTimeout(applyStoredLocale, 50);
  };

  window.setTimeout(applyStoredLocale, 0);
}

installLocaleHydrationGuard();
